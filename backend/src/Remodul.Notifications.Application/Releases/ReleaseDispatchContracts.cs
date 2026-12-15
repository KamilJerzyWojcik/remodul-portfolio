using Remodul.Notifications.Domain;

namespace Remodul.Notifications.Application.Releases;

public sealed record ReleaseDispatchState(
    string ReleaseId,
    ReleaseDispatchStatus Status,
    int AttemptCount,
    int SentCount,
    int GoneCount,
    int FailedCount,
    DateTimeOffset? LastAttemptAtUtc,
    string? LastError);

public sealed record DispatchReleaseNotificationResult(
    bool NotFound,
    bool InProgress,
    ReleaseDispatchState? State);
