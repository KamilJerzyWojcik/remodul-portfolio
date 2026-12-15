using Microsoft.EntityFrameworkCore;
using Remodul.Notifications.Application.Ports;
using Remodul.Notifications.Domain;

namespace Remodul.Notifications.Infrastructure;

public sealed class EfWebPushSubscriptionRepository(DbContext dbContext) : IWebPushSubscriptionRepository
{
    private readonly DbContext _dbContext = dbContext;
    private DbSet<WebPushSubscriptionEntity> Subscriptions => _dbContext.Set<WebPushSubscriptionEntity>();
    private DbSet<ReleaseDeliveryResultEntity> DeliveryResults => _dbContext.Set<ReleaseDeliveryResultEntity>();

    public async Task UpsertAndDeactivateEndpointDuplicates(
        WebPushSubscription subscription,
        DateTimeOffset deactivatedAtUtc,
        CancellationToken cancellationToken)
    {
        var duplicates = await Subscriptions
            .Where(x => x.IsActive
                && x.Endpoint == subscription.Endpoint
                && x.InstallationId != subscription.InstallationId)
            .ToListAsync(cancellationToken);

        foreach (var duplicate in duplicates)
        {
            DeactivateEntity(duplicate, deactivatedAtUtc);
        }

        var existing = await Subscriptions.SingleOrDefaultAsync(
            x => x.InstallationId == subscription.InstallationId,
            cancellationToken);

        if (existing is null)
        {
            Subscriptions.Add(ToEntity(subscription));
        }
        else
        {
            existing.Endpoint = subscription.Endpoint;
            existing.P256Dh = subscription.P256Dh;
            existing.Auth = subscription.Auth;
            existing.ExpirationTimeUtc = subscription.ExpirationTimeUtc;
            existing.Channels = subscription.Channels.Select(NotificationChannelNames.ToStorageValue).ToArray();
            existing.IsActive = subscription.IsActive;
            existing.AccountId = subscription.AccountId;
            existing.UpdatedAtUtc = subscription.UpdatedAtUtc;
            existing.DeactivatedAtUtc = subscription.DeactivatedAtUtc;
        }

        await _dbContext.SaveChangesAsync(cancellationToken);
    }

    public async Task<WebPushSubscription?> GetByInstallationId(string installationId, CancellationToken cancellationToken)
    {
        var entity = await Subscriptions
            .AsNoTracking()
            .SingleOrDefaultAsync(x => x.InstallationId == installationId, cancellationToken);

        return entity is null ? null : ToDomain(entity);
    }

    public async Task PruneDispatchCandidates(
        DateTimeOffset freshSinceUtc,
        DateTimeOffset deactivatedAtUtc,
        CancellationToken cancellationToken)
    {
        var activeSubscriptions = await Subscriptions
            .Where(x => x.IsActive)
            .ToListAsync(cancellationToken);

        foreach (var stale in activeSubscriptions.Where(x => x.UpdatedAtUtc < freshSinceUtc))
        {
            DeactivateEntity(stale, deactivatedAtUtc);
        }

        var duplicateEndpointLosers = activeSubscriptions
            .Where(x => x.IsActive)
            .GroupBy(x => x.Endpoint, StringComparer.Ordinal)
            .SelectMany(group => group
                .OrderByDescending(x => x.UpdatedAtUtc)
                .ThenByDescending(x => x.CreatedAtUtc)
                .ThenBy(x => x.InstallationId, StringComparer.Ordinal)
                .Skip(1))
            .ToList();

        foreach (var duplicate in duplicateEndpointLosers)
        {
            DeactivateEntity(duplicate, deactivatedAtUtc);
        }

        await _dbContext.SaveChangesAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<WebPushSubscription>> ListDispatchCandidatesBatch(
        NotificationChannel channel,
        string releaseId,
        int dispatchAttemptNumber,
        DateTimeOffset freshSinceUtc,
        int take,
        CancellationToken cancellationToken)
    {
        var storageValue = NotificationChannelNames.ToStorageValue(channel);
        var sentStatus = ReleaseDeliveryStatus.SentToPushService.ToString();
        // Skip only installations already delivered for this release or already processed in the current attempt.
        var entities = await Subscriptions
            .AsNoTracking()
            .Where(x => x.IsActive && x.UpdatedAtUtc >= freshSinceUtc && x.Channels.Contains(storageValue))
            .Where(x => !DeliveryResults.Any(result =>
                result.ReleaseId == releaseId
                && result.InstallationId == x.InstallationId
                && (result.Status == sentStatus
                    || result.LastDispatchAttemptNumber == dispatchAttemptNumber)))
            .OrderBy(x => x.InstallationId)
            .Take(take)
            .ToListAsync(cancellationToken);

        return entities.Select(ToDomain).ToList();
    }

    public async Task<IReadOnlyList<WebPushSubscription>> ListActiveAccountDispatchCandidates(
        NotificationChannel channel,
        IReadOnlyCollection<Guid> accountIds,
        DateTimeOffset freshSinceUtc,
        int take,
        CancellationToken cancellationToken)
    {
        if (accountIds.Count == 0)
        {
            return [];
        }

        var storageValue = NotificationChannelNames.ToStorageValue(channel);
        var entities = await Subscriptions
            .AsNoTracking()
            .Where(x => x.IsActive
                && x.UpdatedAtUtc >= freshSinceUtc
                && x.AccountId.HasValue
                && accountIds.Contains(x.AccountId.Value)
                && x.Channels.Contains(storageValue))
            .OrderBy(x => x.InstallationId)
            .Take(take)
            .ToListAsync(cancellationToken);

        return entities.Select(ToDomain).ToList();
    }

    public async Task Deactivate(string installationId, DateTimeOffset deactivatedAtUtc, CancellationToken cancellationToken)
    {
        var entity = await Subscriptions.SingleOrDefaultAsync(x => x.InstallationId == installationId, cancellationToken);
        if (entity is null)
        {
            return;
        }

        DeactivateEntity(entity, deactivatedAtUtc);
        await _dbContext.SaveChangesAsync(cancellationToken);
    }

    public async Task Deactivate(
        string installationId,
        Guid accountId,
        DateTimeOffset deactivatedAtUtc,
        CancellationToken cancellationToken)
    {
        var entity = await Subscriptions.SingleOrDefaultAsync(
            x => x.InstallationId == installationId && x.AccountId == accountId,
            cancellationToken);
        if (entity is null)
        {
            return;
        }

        DeactivateEntity(entity, deactivatedAtUtc);
        await _dbContext.SaveChangesAsync(cancellationToken);
    }

    private static void DeactivateEntity(WebPushSubscriptionEntity entity, DateTimeOffset deactivatedAtUtc)
    {
        entity.IsActive = false;
        entity.DeactivatedAtUtc = deactivatedAtUtc;
        entity.UpdatedAtUtc = deactivatedAtUtc;
    }

    private static WebPushSubscriptionEntity ToEntity(WebPushSubscription subscription)
        => new()
        {
            InstallationId = subscription.InstallationId,
            Endpoint = subscription.Endpoint,
            P256Dh = subscription.P256Dh,
            Auth = subscription.Auth,
            ExpirationTimeUtc = subscription.ExpirationTimeUtc,
            Channels = subscription.Channels.Select(NotificationChannelNames.ToStorageValue).ToArray(),
            IsActive = subscription.IsActive,
            AccountId = subscription.AccountId,
            CreatedAtUtc = subscription.CreatedAtUtc,
            UpdatedAtUtc = subscription.UpdatedAtUtc,
            DeactivatedAtUtc = subscription.DeactivatedAtUtc,
        };

    private static WebPushSubscription ToDomain(WebPushSubscriptionEntity entity)
        => new(
            InstallationId: entity.InstallationId,
            Endpoint: entity.Endpoint,
            P256Dh: entity.P256Dh,
            Auth: entity.Auth,
            ExpirationTimeUtc: entity.ExpirationTimeUtc,
            Channels: entity.Channels.Select(NotificationChannelNames.FromStorageValueOrDefault).ToList(),
            IsActive: entity.IsActive,
            AccountId: entity.AccountId,
            CreatedAtUtc: entity.CreatedAtUtc,
            UpdatedAtUtc: entity.UpdatedAtUtc,
            DeactivatedAtUtc: entity.DeactivatedAtUtc);

}
