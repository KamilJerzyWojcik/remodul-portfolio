using Remodul.Notifications.Application.Ports;
using Remodul.Notifications.Domain;

namespace Remodul.Notifications.Application.WebPush;

public sealed class UpsertWebPushSubscription(
    IWebPushSubscriptionRepository subscriptions,
    IWebPushEndpointPolicy endpointPolicy,
    TimeProvider timeProvider)
{
    private readonly IWebPushSubscriptionRepository _subscriptions = subscriptions;
    private readonly IWebPushEndpointPolicy _endpointPolicy = endpointPolicy;
    private readonly TimeProvider _timeProvider = timeProvider;

    public async Task<UpsertWebPushSubscriptionResult> Handle(WebPushSubscriptionPayload payload, CancellationToken cancellationToken)
    {
        var endpointValidation = await _endpointPolicy.Validate(payload.Endpoint, cancellationToken);
        if (!endpointValidation.IsAllowed || string.IsNullOrWhiteSpace(endpointValidation.NormalizedEndpoint))
        {
            return UpsertWebPushSubscriptionResult.Rejected(endpointValidation.ErrorCode);
        }

        var now = _timeProvider.GetUtcNow();
        var subscription = new WebPushSubscription(
            InstallationId: payload.InstallationId,
            Endpoint: endpointValidation.NormalizedEndpoint,
            P256Dh: payload.P256Dh,
            Auth: payload.Auth,
            ExpirationTimeUtc: payload.ExpirationTimeUtc,
            Channels: payload.Channels,
            IsActive: true,
            AccountId: payload.AccountId,
            CreatedAtUtc: now,
            UpdatedAtUtc: now,
            DeactivatedAtUtc: null);

        await _subscriptions.UpsertAndDeactivateEndpointDuplicates(subscription, now, cancellationToken);
        return UpsertWebPushSubscriptionResult.Success();
    }
}

public sealed record UpsertWebPushSubscriptionResult(bool IsSuccess, string? ErrorCode)
{
    public static UpsertWebPushSubscriptionResult Success()
        => new(true, null);

    public static UpsertWebPushSubscriptionResult Rejected(string? errorCode)
        => new(false, errorCode ?? WebPushEndpointPolicyErrorCodes.EndpointNotAllowed);
}
