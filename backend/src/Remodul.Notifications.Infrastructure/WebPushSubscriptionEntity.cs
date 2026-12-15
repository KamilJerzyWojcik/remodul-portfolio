namespace Remodul.Notifications.Infrastructure;

public sealed class WebPushSubscriptionEntity
{
    public required string InstallationId { get; set; }
    public required string Endpoint { get; set; }
    public required string P256Dh { get; set; }
    public required string Auth { get; set; }
    public DateTimeOffset? ExpirationTimeUtc { get; set; }
    public required string[] Channels { get; set; }
    public bool IsActive { get; set; }
    public Guid? AccountId { get; set; }
    public DateTimeOffset CreatedAtUtc { get; set; }
    public DateTimeOffset UpdatedAtUtc { get; set; }
    public DateTimeOffset? DeactivatedAtUtc { get; set; }
}
