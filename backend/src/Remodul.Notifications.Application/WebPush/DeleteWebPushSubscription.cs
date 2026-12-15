using Remodul.Notifications.Application.Ports;

namespace Remodul.Notifications.Application.WebPush;

public sealed class DeleteWebPushSubscription(IWebPushSubscriptionRepository subscriptions, TimeProvider timeProvider)
{
    private readonly IWebPushSubscriptionRepository _subscriptions = subscriptions;
    private readonly TimeProvider _timeProvider = timeProvider;

    public Task Handle(string installationId, Guid accountId, CancellationToken cancellationToken)
        => _subscriptions.Deactivate(installationId, accountId, _timeProvider.GetUtcNow(), cancellationToken);
}
