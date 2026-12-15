using Microsoft.EntityFrameworkCore;
using Remodul.Notifications.Application.Ports;
using Remodul.Notifications.Application.Releases;
using Remodul.Notifications.Domain;

namespace Remodul.Notifications.Infrastructure;

public sealed class EfReleasePublicationRepository(DbContext dbContext) : IReleasePublicationRepository
{
    private readonly DbContext _dbContext = dbContext;
    private DbSet<ReleaseAnnouncementEntity> Releases => _dbContext.Set<ReleaseAnnouncementEntity>();
    private DbSet<ReleaseDispatchEntity> Dispatches => _dbContext.Set<ReleaseDispatchEntity>();
    private DbSet<ReleaseDeliveryResultEntity> DeliveryResults => _dbContext.Set<ReleaseDeliveryResultEntity>();

    public async Task<ReleaseDispatchState> Enqueue(ReleaseAnnouncement releaseAnnouncement, CancellationToken cancellationToken)
    {
        var existing = await GetStatus(releaseAnnouncement.ReleaseId, cancellationToken);
        if (existing is not null)
        {
            return existing;
        }

        var existingRelease = await Releases.SingleOrDefaultAsync(
            x => x.ReleaseId == releaseAnnouncement.ReleaseId,
            cancellationToken);
        if (existingRelease is null)
        {
            Releases.Add(new ReleaseAnnouncementEntity
            {
                ReleaseId = releaseAnnouncement.ReleaseId,
                GitSha = releaseAnnouncement.GitSha,
                BuiltAtUtc = releaseAnnouncement.BuiltAtUtc,
                Title = releaseAnnouncement.Title,
                Body = releaseAnnouncement.Body,
                Url = releaseAnnouncement.Url,
                PublishedAtUtc = releaseAnnouncement.PublishedAtUtc,
                PublishedByAccountId = releaseAnnouncement.PublishedByAccountId,
            });
        }

        Dispatches.Add(new ReleaseDispatchEntity
        {
            ReleaseId = releaseAnnouncement.ReleaseId,
            Status = ReleaseDispatchStatus.Queued.ToString(),
            AttemptCount = 0,
        });

        try
        {
            await _dbContext.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException)
        {
            // Treat concurrent enqueue as idempotent and read the current state.
        }

        return await GetStatus(releaseAnnouncement.ReleaseId, cancellationToken)
            ?? throw new InvalidOperationException($"Release dispatch state not found for {releaseAnnouncement.ReleaseId}.");
    }

    public async Task<ReleaseAnnouncement?> GetAnnouncement(string releaseId, CancellationToken cancellationToken)
    {
        var entity = await Releases
            .AsNoTracking()
            .SingleOrDefaultAsync(x => x.ReleaseId == releaseId, cancellationToken);

        return entity is null
            ? null
            : new ReleaseAnnouncement(
                entity.ReleaseId,
                entity.GitSha,
                entity.BuiltAtUtc,
                entity.Title,
                entity.Body,
                entity.Url,
                entity.PublishedAtUtc,
                entity.PublishedByAccountId);
    }

    public async Task<ReleaseDispatchState?> GetStatus(string releaseId, CancellationToken cancellationToken)
    {
        var dispatch = await Dispatches
            .AsNoTracking()
            .SingleOrDefaultAsync(x => x.ReleaseId == releaseId, cancellationToken);
        if (dispatch is null)
        {
            return null;
        }

        var deliveryResults = await DeliveryResults
            .AsNoTracking()
            .Where(x => x.ReleaseId == releaseId)
            .ToListAsync(cancellationToken);

        return new ReleaseDispatchState(
            dispatch.ReleaseId,
            ParseDispatchStatus(dispatch.Status),
            dispatch.AttemptCount,
            deliveryResults.Count(x => ParseDeliveryStatus(x.Status) == ReleaseDeliveryStatus.SentToPushService),
            deliveryResults.Count(x => ParseDeliveryStatus(x.Status) == ReleaseDeliveryStatus.Gone),
            deliveryResults.Count(x => ParseDeliveryStatus(x.Status) == ReleaseDeliveryStatus.Failed),
            dispatch.LastAttemptAtUtc,
            dispatch.LastError);
    }

    public async Task<ReleaseDispatchState?> TryStartDispatch(
        string releaseId,
        DateTimeOffset startedAtUtc,
        DateTimeOffset leaseExpiresAtUtc,
        CancellationToken cancellationToken)
    {
        var affected = await Dispatches
            .Where(x => x.ReleaseId == releaseId)
            .Where(x =>
                x.Status == ReleaseDispatchStatus.Queued.ToString()
                || x.Status == ReleaseDispatchStatus.RetryScheduled.ToString()
                || x.Status == ReleaseDispatchStatus.Failed.ToString()
                || (x.Status == ReleaseDispatchStatus.Processing.ToString() && x.LeaseExpiresAtUtc != null && x.LeaseExpiresAtUtc < startedAtUtc))
            .ExecuteUpdateAsync(setters => setters
                .SetProperty(x => x.Status, _ => ReleaseDispatchStatus.Processing.ToString())
                .SetProperty(x => x.AttemptCount, x => x.AttemptCount + 1)
                .SetProperty(x => x.LastAttemptAtUtc, _ => startedAtUtc)
                .SetProperty(x => x.LeaseExpiresAtUtc, _ => leaseExpiresAtUtc)
                .SetProperty(x => x.LastError, _ => null),
                cancellationToken);

        if (affected == 0)
        {
            return null;
        }

        return await GetStatus(releaseId, cancellationToken);
    }

    public async Task RecordDeliveryResult(
        string releaseId,
        string installationId,
        ReleaseDeliveryStatus status,
        int dispatchAttemptNumber,
        DateTimeOffset attemptedAtUtc,
        string? lastError,
        CancellationToken cancellationToken)
    {
        var entity = await DeliveryResults.SingleOrDefaultAsync(
            x => x.ReleaseId == releaseId && x.InstallationId == installationId,
            cancellationToken);

        if (entity is null)
        {
            DeliveryResults.Add(new ReleaseDeliveryResultEntity
            {
                ReleaseId = releaseId,
                InstallationId = installationId,
                Status = status.ToString(),
                AttemptCount = 1,
                LastDispatchAttemptNumber = dispatchAttemptNumber,
                LastAttemptAtUtc = attemptedAtUtc,
                LastError = lastError,
            });
        }
        else
        {
            entity.Status = status.ToString();
            entity.AttemptCount += 1;
            entity.LastDispatchAttemptNumber = dispatchAttemptNumber;
            entity.LastAttemptAtUtc = attemptedAtUtc;
            entity.LastError = lastError;
        }

        await _dbContext.SaveChangesAsync(cancellationToken);
    }

    public async Task<ReleaseDispatchState> FinishDispatch(
        string releaseId,
        ReleaseDispatchStatus status,
        string? lastError,
        CancellationToken cancellationToken)
    {
        var entity = await Dispatches.SingleOrDefaultAsync(x => x.ReleaseId == releaseId, cancellationToken)
            ?? throw new InvalidOperationException($"Release dispatch state not found for {releaseId}.");

        entity.Status = status.ToString();
        entity.LeaseExpiresAtUtc = null;
        entity.LastError = lastError;

        await _dbContext.SaveChangesAsync(cancellationToken);

        return await GetStatus(releaseId, cancellationToken)
            ?? throw new InvalidOperationException($"Release dispatch state not found for {releaseId}.");
    }

    private static ReleaseDispatchStatus ParseDispatchStatus(string status)
        => Enum.TryParse<ReleaseDispatchStatus>(status, out var parsed)
            ? parsed
            : ReleaseDispatchStatus.Queued;

    private static ReleaseDeliveryStatus ParseDeliveryStatus(string status)
        => Enum.TryParse<ReleaseDeliveryStatus>(status, out var parsed)
            ? parsed
            : ReleaseDeliveryStatus.Failed;
}
