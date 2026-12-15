namespace Remodul.Notifications.Domain;

public enum ReleaseDispatchStatus
{
    Queued = 1,
    Processing = 2,
    RetryScheduled = 3,
    Succeeded = 4,
    Failed = 5,
}
