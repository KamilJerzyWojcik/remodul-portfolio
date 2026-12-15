using Remodul.Notifications.Application.Ports;
using Remodul.Notifications.Domain;

namespace Remodul.Notifications.Application.WebPush;

public sealed class ClaimWebPushSubscription(IWebPushSubscriptionRepository subscriptions, TimeProvider timeProvider)
{
    private readonly IWebPushSubscriptionRepository _subscriptions = subscriptions;
    private readonly TimeProvider _timeProvider = timeProvider;

    public async Task<bool> Handle(string installationId, Guid accountId, CancellationToken cancellationToken)
    {
        var existing = await _subscriptions.GetByInstallationId(installationId, cancellationToken);
        if (existing is null)
        {
            return false;
        }

        if (existing.AccountId != accountId)
        {
            return false;
        }

        var now = _timeProvider.GetUtcNow();
        var claimed = existing with
        {
            UpdatedAtUtc = now,
            IsActive = true,
            DeactivatedAtUtc = null,
        };

        await _subscriptions.UpsertAndDeactivateEndpointDuplicates(claimed, now, cancellationToken);
        return true;
    }
}
