using System.Security.Cryptography;
using System.Text;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Remodul.Notifications.Application.Ports;
using Remodul.Notifications.Application.WebPush;
using Remodul.Notifications.Domain;

namespace Remodul.Notifications.Application.Releases;

public sealed class DispatchReleaseNotification(
    IReleasePublicationRepository releases,
    IWebPushSubscriptionRepository subscriptions,
    IWebPushDeliveryClient deliveryClient,
    IWebPushEndpointPolicy endpointPolicy,
    TimeProvider timeProvider,
    ILogger<DispatchReleaseNotification> logger,
    IOptions<DispatchReleaseNotificationOptions> options)
{
    private static readonly TimeSpan DispatchLeaseDuration = TimeSpan.FromMinutes(5);
    private const int MaxAutomaticAttempts = 3;

    private readonly IReleasePublicationRepository _releases = releases;
    private readonly IWebPushSubscriptionRepository _subscriptions = subscriptions;
    private readonly IWebPushDeliveryClient _deliveryClient = deliveryClient;
    private readonly IWebPushEndpointPolicy _endpointPolicy = endpointPolicy;
    private readonly TimeProvider _timeProvider = timeProvider;
    private readonly ILogger<DispatchReleaseNotification> _logger = logger;
    private readonly int _dispatchBatchSize = Math.Max(1, options.Value.BatchSize);
    private readonly int _subscriptionFreshnessDays = Math.Max(1, options.Value.SubscriptionFreshnessDays);

    public async Task<DispatchReleaseNotificationResult> Handle(string releaseId, CancellationToken cancellationToken)
    {
        var currentState = await _releases.GetStatus(releaseId, cancellationToken);
        if (currentState is null)
        {
            return new DispatchReleaseNotificationResult(true, false, null);
        }

        if (currentState.Status == ReleaseDispatchStatus.Succeeded)
        {
            return new DispatchReleaseNotificationResult(false, false, currentState);
        }

        var now = _timeProvider.GetUtcNow();
        var startedState = await _releases.TryStartDispatch(
            releaseId,
            now,
            now.Add(DispatchLeaseDuration),
            cancellationToken);

        if (startedState is null)
        {
            var busyState = await _releases.GetStatus(releaseId, cancellationToken) ?? currentState;
            return new DispatchReleaseNotificationResult(false, busyState.Status == ReleaseDispatchStatus.Processing, busyState);
        }

        var release = await _releases.GetAnnouncement(releaseId, cancellationToken);
        if (release is null)
        {
            return new DispatchReleaseNotificationResult(true, false, null);
        }

        string? dispatchError = null;
        var finalStatus = ReleaseDispatchStatus.Succeeded;
        var dispatchStartedAtUtc = startedState.LastAttemptAtUtc ?? now;
        var currentDispatchAttemptNumber = startedState.AttemptCount;
        var freshSinceUtc = dispatchStartedAtUtc.AddDays(-_subscriptionFreshnessDays);

        _logger.LogInformation(
            "Starting release dispatch {ReleaseId} attempt {DispatchAttemptNumber} with batch size {DispatchBatchSize}.",
            release.ReleaseId,
            currentDispatchAttemptNumber,
            _dispatchBatchSize);

        await _subscriptions.PruneDispatchCandidates(freshSinceUtc, dispatchStartedAtUtc, cancellationToken);

        while (true)
        {
            var activeSubscriptions = await _subscriptions.ListDispatchCandidatesBatch(
                NotificationChannel.AppRelease,
                release.ReleaseId,
                currentDispatchAttemptNumber,
                freshSinceUtc,
                _dispatchBatchSize,
                cancellationToken);
            if (activeSubscriptions.Count == 0)
            {
                break;
            }

            foreach (var subscription in activeSubscriptions)
            {
                try
                {
                    var endpointValidation = await _endpointPolicy.Validate(subscription.Endpoint, cancellationToken);
                    if (!endpointValidation.IsAllowed)
                    {
                        await _subscriptions.Deactivate(subscription.InstallationId, dispatchStartedAtUtc, cancellationToken);
                        await _releases.RecordDeliveryResult(
                            release.ReleaseId,
                            subscription.InstallationId,
                            ReleaseDeliveryStatus.Failed,
                            currentDispatchAttemptNumber,
                            dispatchStartedAtUtc,
                            WebPushEndpointPolicyErrorCodes.DispatchEndpointNotAllowed,
                            cancellationToken);
                        LogDeliveryDiagnostic(
                            release.ReleaseId,
                            subscription.InstallationId,
                            currentDispatchAttemptNumber,
                            ReleaseDeliveryStatus.Failed,
                            statusCode: null,
                            subscription.Endpoint);
                        continue;
                    }

                    var result = await _deliveryClient.SendNotification(
                        new WebPushDeliveryRequest(
                            subscription.InstallationId,
                            subscription.Endpoint,
                            subscription.P256Dh,
                            subscription.Auth,
                            release.ReleaseId,
                            release.Title,
                            release.Body,
                            release.Url,
                            $"release-{release.ReleaseId}",
                            new Dictionary<string, string?>
                            {
                                ["releaseId"] = release.ReleaseId,
                            }),
                        cancellationToken);

                    if (result.IsSuccess)
                    {
                        await _releases.RecordDeliveryResult(
                            release.ReleaseId,
                            subscription.InstallationId,
                            ReleaseDeliveryStatus.SentToPushService,
                            currentDispatchAttemptNumber,
                            dispatchStartedAtUtc,
                            lastError: null,
                            cancellationToken);
                        LogDeliveryDiagnostic(
                            release.ReleaseId,
                            subscription.InstallationId,
                            currentDispatchAttemptNumber,
                            ReleaseDeliveryStatus.SentToPushService,
                            statusCode: null,
                            subscription.Endpoint);
                        continue;
                    }

                    if (result.StatusCode is 404 or 410)
                    {
                        await _subscriptions.Deactivate(subscription.InstallationId, dispatchStartedAtUtc, cancellationToken);
                        await _releases.RecordDeliveryResult(
                            release.ReleaseId,
                            subscription.InstallationId,
                            ReleaseDeliveryStatus.Gone,
                            currentDispatchAttemptNumber,
                            dispatchStartedAtUtc,
                            lastError: $"HTTP_{result.StatusCode}",
                            cancellationToken);
                        LogDeliveryDiagnostic(
                            release.ReleaseId,
                            subscription.InstallationId,
                            currentDispatchAttemptNumber,
                            ReleaseDeliveryStatus.Gone,
                            result.StatusCode,
                            subscription.Endpoint);
                        continue;
                    }

                    dispatchError = $"HTTP_{result.StatusCode ?? 0}";
                    finalStatus = startedState.AttemptCount >= MaxAutomaticAttempts
                        ? ReleaseDispatchStatus.Failed
                        : ReleaseDispatchStatus.RetryScheduled;

                    await _releases.RecordDeliveryResult(
                        release.ReleaseId,
                        subscription.InstallationId,
                        ReleaseDeliveryStatus.Failed,
                        currentDispatchAttemptNumber,
                        dispatchStartedAtUtc,
                        dispatchError,
                        cancellationToken);
                    LogDeliveryDiagnostic(
                        release.ReleaseId,
                        subscription.InstallationId,
                        currentDispatchAttemptNumber,
                        ReleaseDeliveryStatus.Failed,
                        result.StatusCode,
                        subscription.Endpoint);
                }
                catch (Exception exception)
                {
                    dispatchError = exception.Message;
                    finalStatus = startedState.AttemptCount >= MaxAutomaticAttempts
                        ? ReleaseDispatchStatus.Failed
                        : ReleaseDispatchStatus.RetryScheduled;

                    await _releases.RecordDeliveryResult(
                        release.ReleaseId,
                        subscription.InstallationId,
                        ReleaseDeliveryStatus.Failed,
                        currentDispatchAttemptNumber,
                        dispatchStartedAtUtc,
                        dispatchError,
                        cancellationToken);
                    LogDeliveryDiagnostic(
                        release.ReleaseId,
                        subscription.InstallationId,
                        currentDispatchAttemptNumber,
                        ReleaseDeliveryStatus.Failed,
                        statusCode: null,
                        subscription.Endpoint,
                        exception);
                }
            }
        }

        var finishedState = await _releases.FinishDispatch(
            releaseId,
            finalStatus,
            finalStatus == ReleaseDispatchStatus.Succeeded ? null : dispatchError,
            cancellationToken);

        _logger.LogInformation(
            "Finished release dispatch {ReleaseId} attempt {DispatchAttemptNumber} with status {FinalStatus}. Sent={SentCount} Gone={GoneCount} Failed={FailedCount} LastError={LastError}.",
            releaseId,
            currentDispatchAttemptNumber,
            finishedState.Status,
            finishedState.SentCount,
            finishedState.GoneCount,
            finishedState.FailedCount,
            finishedState.LastError);

        return new DispatchReleaseNotificationResult(false, false, finishedState);
    }

    private void LogDeliveryDiagnostic(
        string releaseId,
        string installationId,
        int attempt,
        ReleaseDeliveryStatus result,
        int? statusCode,
        string endpoint,
        Exception? exception = null)
    {
        var endpointHash = HashEndpoint(endpoint);

        if (exception is not null)
        {
            _logger.LogWarning(
                exception,
                "Release delivery diagnostic for {ReleaseId} installation {InstallationId} attempt {Attempt} result {Result} statusCode {StatusCode} endpointHash {EndpointHash}.",
                releaseId,
                installationId,
                attempt,
                result,
                statusCode,
                endpointHash);
            return;
        }

        if (result == ReleaseDeliveryStatus.SentToPushService)
        {
            _logger.LogInformation(
                "Release delivery diagnostic for {ReleaseId} installation {InstallationId} attempt {Attempt} result {Result} statusCode {StatusCode} endpointHash {EndpointHash}.",
                releaseId,
                installationId,
                attempt,
                result,
                statusCode,
                endpointHash);
            return;
        }

        _logger.LogWarning(
            "Release delivery diagnostic for {ReleaseId} installation {InstallationId} attempt {Attempt} result {Result} statusCode {StatusCode} endpointHash {EndpointHash}.",
            releaseId,
            installationId,
            attempt,
            result,
            statusCode,
            endpointHash);
    }

    private static string HashEndpoint(string endpoint)
    {
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(endpoint));
        return Convert.ToHexString(bytes)[..12];
    }
}
