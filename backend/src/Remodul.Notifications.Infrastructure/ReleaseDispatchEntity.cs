namespace Remodul.Notifications.Infrastructure;

public sealed class ReleaseDispatchEntity
{
    public required string ReleaseId { get; set; }
    public required string Status { get; set; }
    public int AttemptCount { get; set; }
    public DateTimeOffset? LastAttemptAtUtc { get; set; }
    public DateTimeOffset? LeaseExpiresAtUtc { get; set; }
    public string? LastError { get; set; }
}
