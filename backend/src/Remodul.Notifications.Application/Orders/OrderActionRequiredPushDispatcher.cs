using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Remodul.Notifications.Application.Ports;
using Remodul.Notifications.Application.Releases;
using Remodul.Notifications.Application.WebPush;
using Remodul.Notifications.Domain;

namespace Remodul.Notifications.Application.Orders;

public interface IOrderActionRequiredPushDispatcher
{
    Task<OrderActionRequiredPushDispatchResult> Dispatch(
        OrderActionRequiredPushDispatchRequest request,
        CancellationToken cancellationToken);
}

public sealed record OrderActionRequiredPushDispatchRequest(
    string Channel,
    Guid OrderId,
    string EventKind,
    string Title,
    string Body,
    string Url,
    IReadOnlyCollection<Guid> TargetAccountIds,
    string Version,
    IReadOnlyDictionary<string, string?>? Data = null);

public sealed record OrderActionRequiredPushDispatchResult(int SentCount, int GoneCount, int FailedCount);

public static class OrderActionRequiredPushChannelNames
{
    public const string CoordinatorAlerts = NotificationChannelNames.OrderCoordinatorAlerts;
    public const string PartnerActions = NotificationChannelNames.OrderPartnerActions;
    public const string WarehousemanActions = NotificationChannelNames.OrderWarehousemanActions;
    public const string ForemanActions = NotificationChannelNames.OrderForemanActions;
}

public interface ICoordinatorOrderAlertDispatcher
{
    Task<CoordinatorOrderAlertDispatchResult> Dispatch(
        CoordinatorOrderAlertDispatchRequest request,
        CancellationToken cancellationToken);
}

public sealed record CoordinatorOrderAlertDispatchRequest(
    Guid OrderId,
    string EventKind,
    string Title,
    string Body,
    string Url,
    IReadOnlyCollection<Guid> TargetAccountIds,
    string? Version = null);

public sealed record CoordinatorOrderAlertDispatchResult(int SentCount, int GoneCount, int FailedCount);

public sealed class CoordinatorOrderAlertDispatcher(IOrderActionRequiredPushDispatcher dispatcher) : ICoordinatorOrderAlertDispatcher
{
    private readonly IOrderActionRequiredPushDispatcher _dispatcher = dispatcher;

    public async Task<CoordinatorOrderAlertDispatchResult> Dispatch(
        CoordinatorOrderAlertDispatchRequest request,
        CancellationToken cancellationToken)
    {
        var result = await _dispatcher.Dispatch(
            new OrderActionRequiredPushDispatchRequest(
                OrderActionRequiredPushChannelNames.CoordinatorAlerts,
                request.OrderId,
                request.EventKind,
                request.Title,
                request.Body,
                request.Url,
                request.TargetAccountIds,
                request.Version ?? "legacy"),
            cancellationToken);

        return new CoordinatorOrderAlertDispatchResult(result.SentCount, result.GoneCount, result.FailedCount);
    }
}

public sealed class OrderActionRequiredPushDispatcher(
    IWebPushSubscriptionRepository subscriptions,
    IWebPushDeliveryClient deliveryClient,
    IWebPushEndpointPolicy endpointPolicy,
    TimeProvider timeProvider,
    ILogger<OrderActionRequiredPushDispatcher> logger,
    IOptions<DispatchReleaseNotificationOptions> options) : IOrderActionRequiredPushDispatcher
{
    private static readonly HashSet<string> AllowedAdditionalDataKeys = new(StringComparer.Ordinal)
    {
        "flow",
        "objectId",
        "submissionId",
    };

    private readonly IWebPushSubscriptionRepository _subscriptions = subscriptions;
    private readonly IWebPushDeliveryClient _deliveryClient = deliveryClient;
    private readonly IWebPushEndpointPolicy _endpointPolicy = endpointPolicy;
    private readonly TimeProvider _timeProvider = timeProvider;
    private readonly ILogger<OrderActionRequiredPushDispatcher> _logger = logger;
    private readonly int _subscriptionFreshnessDays = Math.Max(1, options.Value.SubscriptionFreshnessDays);

    public async Task<OrderActionRequiredPushDispatchResult> Dispatch(
        OrderActionRequiredPushDispatchRequest request,
        CancellationToken cancellationToken)
    {
        var targetAccountIds = request.TargetAccountIds
            .Where(x => x != Guid.Empty)
            .Distinct()
            .ToList();
        if (targetAccountIds.Count == 0)
        {
            return new OrderActionRequiredPushDispatchResult(0, 0, 0);
        }

        var now = _timeProvider.GetUtcNow();
        var freshSinceUtc = now.AddDays(-_subscriptionFreshnessDays);
        await _subscriptions.PruneDispatchCandidates(freshSinceUtc, now, cancellationToken);

        var sentCount = 0;
        var goneCount = 0;
        var failedCount = 0;
        var parsedChannel = NotificationChannelNames.TryParse(request.Channel);
        if (parsedChannel is null)
        {
            _logger.LogWarning(
                "Order action push dispatch skipped for order {OrderId} event {EventKind}: unsupported channel {Channel}.",
                request.OrderId,
                request.EventKind,
                request.Channel);
            return new OrderActionRequiredPushDispatchResult(0, 0, 1);
        }

        var channelName = NotificationChannelNames.ToStorageValue(parsedChannel.Value);
        var normalizedVersion = NormalizeDedupePart(request.Version);
        var normalizedEventKind = NormalizeDedupePart(request.EventKind);
        var notificationId = $"order-{request.OrderId:D}-{channelName}-{normalizedEventKind}-{normalizedVersion}";
        var tag = $"order-{request.OrderId:D}-{channelName}-{normalizedEventKind}";
        var data = BuildPayloadData(request, channelName);

        var candidates = await _subscriptions.ListActiveAccountDispatchCandidates(
            parsedChannel.Value,
            targetAccountIds,
            freshSinceUtc,
            int.MaxValue,
            cancellationToken);

        foreach (var subscription in candidates)
        {
            try
            {
                var endpointValidation = await _endpointPolicy.Validate(subscription.Endpoint, cancellationToken);
                if (!endpointValidation.IsAllowed)
                {
                    failedCount++;
                    await _subscriptions.Deactivate(subscription.InstallationId, now, cancellationToken);
                    LogFailure(request, subscription.InstallationId, statusCode: null, exception: null);
                    continue;
                }

                var result = await _deliveryClient.SendNotification(
                    new WebPushDeliveryRequest(
                        subscription.InstallationId,
                        subscription.Endpoint,
                        subscription.P256Dh,
                        subscription.Auth,
                        notificationId,
                        request.Title,
                        request.Body,
                        request.Url,
                        tag,
                        data),
                    cancellationToken);

                if (result.IsSuccess)
                {
                    sentCount++;
                    continue;
                }

                if (result.StatusCode is 404 or 410)
                {
                    goneCount++;
                    await _subscriptions.Deactivate(subscription.InstallationId, now, cancellationToken);
                    continue;
                }

                failedCount++;
                LogFailure(request, subscription.InstallationId, result.StatusCode, exception: null);
            }
            catch (Exception exception)
            {
                failedCount++;
                LogFailure(request, subscription.InstallationId, statusCode: null, exception);
            }
        }

        return new OrderActionRequiredPushDispatchResult(sentCount, goneCount, failedCount);
    }

    private static Dictionary<string, string?> BuildPayloadData(
        OrderActionRequiredPushDispatchRequest request,
        string channelName)
    {
        var data = new Dictionary<string, string?>(StringComparer.Ordinal)
        {
            ["kind"] = "order_action_required",
            ["channel"] = channelName,
            ["eventKind"] = request.EventKind,
            ["orderId"] = request.OrderId.ToString("D"),
            ["version"] = request.Version,
        };

        if (request.Data is null)
        {
            return data;
        }

        foreach (var item in request.Data)
        {
            if (!AllowedAdditionalDataKeys.Contains(item.Key))
            {
                continue;
            }

            data[item.Key] = item.Value;
        }

        return data;
    }

    private void LogFailure(
        OrderActionRequiredPushDispatchRequest request,
        string installationId,
        int? statusCode,
        Exception? exception)
    {
        if (exception is null)
        {
            _logger.LogWarning(
                "Order action push dispatch failed for order {OrderId} channel {Channel} event {EventKind} installation {InstallationId} statusCode {StatusCode}.",
                request.OrderId,
                request.Channel,
                request.EventKind,
                installationId,
                statusCode);
            return;
        }

        _logger.LogWarning(
            exception,
            "Order action push dispatch failed for order {OrderId} channel {Channel} event {EventKind} installation {InstallationId} statusCode {StatusCode}.",
            request.OrderId,
            request.Channel,
            request.EventKind,
            installationId,
            statusCode);
    }

    private static string NormalizeDedupePart(string value)
        => string.IsNullOrWhiteSpace(value)
            ? "unknown"
            : value.Trim().Replace(" ", "-", StringComparison.Ordinal);
}
