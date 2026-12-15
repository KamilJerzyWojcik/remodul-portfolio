namespace Remodul.Notifications.Domain;

public sealed record WebPushSubscription(
    string InstallationId,
    string Endpoint,
    string P256Dh,
    string Auth,
    DateTimeOffset? ExpirationTimeUtc,
    IReadOnlyList<NotificationChannel> Channels,
    bool IsActive,
    Guid? AccountId,
    DateTimeOffset CreatedAtUtc,
    DateTimeOffset UpdatedAtUtc,
    DateTimeOffset? DeactivatedAtUtc);
