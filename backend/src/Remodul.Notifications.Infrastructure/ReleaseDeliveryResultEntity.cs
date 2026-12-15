namespace Remodul.Notifications.Infrastructure;

public sealed class ReleaseDeliveryResultEntity
{
    public required string ReleaseId { get; set; }
    public required string InstallationId { get; set; }
    public required string Status { get; set; }
    public int AttemptCount { get; set; }
    public int LastDispatchAttemptNumber { get; set; }
    public DateTimeOffset LastAttemptAtUtc { get; set; }
    public string? LastError { get; set; }
}
