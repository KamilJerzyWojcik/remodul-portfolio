namespace Remodul.Notifications.Application.Releases;

public sealed class DispatchReleaseNotificationOptions
{
    public int BatchSize { get; set; } = 10;
    public int SubscriptionFreshnessDays { get; set; } = 30;
}
