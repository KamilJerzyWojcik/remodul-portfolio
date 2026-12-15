namespace Remodul.Notifications.Infrastructure;

public sealed class NotificationsWebPushOptions
{
    public int DispatchBatchSize { get; init; } = 10;
    public int SubscriptionFreshnessDays { get; init; } = 30;
    public string? PublicKey { get; init; }
    public string? PrivateKey { get; init; }
    public string? Subject { get; init; }
    public string[] AllowedEndpointHosts { get; init; } = [];

    public bool IsConfigured =>
        !string.IsNullOrWhiteSpace(PublicKey)
        && !string.IsNullOrWhiteSpace(PrivateKey)
        && !string.IsNullOrWhiteSpace(Subject);
}
