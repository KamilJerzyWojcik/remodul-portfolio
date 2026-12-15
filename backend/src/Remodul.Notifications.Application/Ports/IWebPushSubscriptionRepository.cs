using Remodul.Notifications.Domain;

namespace Remodul.Notifications.Application.Ports;

public interface IWebPushSubscriptionRepository
{
    Task UpsertAndDeactivateEndpointDuplicates(WebPushSubscription subscription, DateTimeOffset deactivatedAtUtc, CancellationToken cancellationToken);
    Task<WebPushSubscription?> GetByInstallationId(string installationId, CancellationToken cancellationToken);
    Task PruneDispatchCandidates(DateTimeOffset freshSinceUtc, DateTimeOffset deactivatedAtUtc, CancellationToken cancellationToken);
    Task<IReadOnlyList<WebPushSubscription>> ListDispatchCandidatesBatch(
        NotificationChannel channel,
        string releaseId,
        int dispatchAttemptNumber,
        DateTimeOffset freshSinceUtc,
        int take,
        CancellationToken cancellationToken);
    Task<IReadOnlyList<WebPushSubscription>> ListActiveAccountDispatchCandidates(
        NotificationChannel channel,
        IReadOnlyCollection<Guid> accountIds,
        DateTimeOffset freshSinceUtc,
        int take,
        CancellationToken cancellationToken);
    Task Deactivate(string installationId, DateTimeOffset deactivatedAtUtc, CancellationToken cancellationToken);
    Task Deactivate(string installationId, Guid accountId, DateTimeOffset deactivatedAtUtc, CancellationToken cancellationToken);
}
