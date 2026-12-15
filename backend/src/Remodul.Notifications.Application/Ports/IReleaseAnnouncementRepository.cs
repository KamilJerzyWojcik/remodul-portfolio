using Remodul.Notifications.Application.Releases;
using Remodul.Notifications.Domain;

namespace Remodul.Notifications.Application.Ports;

public interface IReleasePublicationRepository
{
    Task<ReleaseDispatchState> Enqueue(ReleaseAnnouncement releaseAnnouncement, CancellationToken cancellationToken);
    Task<ReleaseAnnouncement?> GetAnnouncement(string releaseId, CancellationToken cancellationToken);
    Task<ReleaseDispatchState?> GetStatus(string releaseId, CancellationToken cancellationToken);
    Task<ReleaseDispatchState?> TryStartDispatch(
        string releaseId,
        DateTimeOffset startedAtUtc,
        DateTimeOffset leaseExpiresAtUtc,
        CancellationToken cancellationToken);
    Task RecordDeliveryResult(
        string releaseId,
        string installationId,
        ReleaseDeliveryStatus status,
        int dispatchAttemptNumber,
        DateTimeOffset attemptedAtUtc,
        string? lastError,
        CancellationToken cancellationToken);
    Task<ReleaseDispatchState> FinishDispatch(
        string releaseId,
        ReleaseDispatchStatus status,
        string? lastError,
        CancellationToken cancellationToken);
}
