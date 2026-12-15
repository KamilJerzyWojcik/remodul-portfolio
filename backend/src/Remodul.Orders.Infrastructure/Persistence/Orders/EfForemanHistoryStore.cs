using Microsoft.EntityFrameworkCore;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class EfForemanHistoryStore(DbContext db) : IOrderForemanHistoryStore
{
    private readonly DbContext _db = db;

    public Guid Append(ForemanHistoryAppend entry)
    {
        var entryId = Guid.NewGuid();
        var metadata = ForemanHistoryMetadataReader.FromPayload(entry.PayloadJson);
        var eventType = ForemanHistoryEventKindPersistenceMapper.ToWire(entry.EventKind);
        _db.Set<OrderV2HistoryEntryEntity>().Add(new OrderV2HistoryEntryEntity
        {
            Id = entryId,
            OrderId = entry.OrderId,
            OccurredAt = entry.OccurredAt,
            EventType = eventType,
            ActorRole = entry.ActorRole,
            ActorAccountId = entry.ActorAccountId,
            PayloadJson = entry.PayloadJson,
            MutationId = metadata.MutationId,
            MediaId = metadata.MediaId,
            RequestId = metadata.RequestId,
            SyncRefId = metadata.SyncRefId,
            ObjectId = metadata.ObjectId,
        });

        if (!string.IsNullOrWhiteSpace(metadata.MutationId)
            && !HasPendingMutationLog(entry.OrderId, eventType, metadata.MutationId))
        {
            _db.Set<OrderV2ForemanMutationLogEntity>().Add(new OrderV2ForemanMutationLogEntity
            {
                Id = Guid.NewGuid(),
                OrderId = entry.OrderId,
                EventType = eventType,
                MutationId = metadata.MutationId,
                HistoryEntryId = entryId,
                OccurredAt = entry.OccurredAt,
            });
        }

        return entryId;
    }

    public Task<bool> Exists(
        Guid orderId,
        ForemanHistoryEventKind eventKind,
        CancellationToken ct)
        => Query(orderId, eventKind).AnyAsync(ct);

    public Task<int> Count(
        Guid orderId,
        ForemanHistoryEventKind eventKind,
        CancellationToken ct)
        => Query(orderId, eventKind).CountAsync(ct);

    public Task<bool> ExistsByMutation(
        Guid orderId,
        ForemanHistoryEventKind eventKind,
        string mutationId,
        CancellationToken ct)
        => MutationLogQuery(orderId, eventKind)
            .AnyAsync(
                x => x.MutationId == mutationId,
                ct);

    public Task<bool> ExistsByMediaId(
        Guid orderId,
        ForemanHistoryEventKind eventKind,
        string mediaId,
        CancellationToken ct)
        => Query(orderId, eventKind)
            .AnyAsync(
                x => x.MediaId == mediaId,
                ct);

    public Task<bool> ExistsByRequestId(
        Guid orderId,
        ForemanHistoryEventKind eventKind,
        string requestId,
        CancellationToken ct)
        => Query(orderId, eventKind)
            .AnyAsync(
                x => x.RequestId == requestId,
                ct);

    public Task<string?> FindPayloadByMutation(
        Guid orderId,
        ForemanHistoryEventKind eventKind,
        string mutationId,
        CancellationToken ct)
        => (
            from mutation in MutationLogQuery(orderId, eventKind)
            join history in _db.Set<OrderV2HistoryEntryEntity>().AsNoTracking()
                on mutation.HistoryEntryId equals history.Id
            where mutation.MutationId == mutationId
            orderby mutation.OccurredAt descending, mutation.HistoryEntryId descending
            select history.PayloadJson)
            .FirstOrDefaultAsync(ct);

    public Task<string?> FindLatestPayload(
        Guid orderId,
        ForemanHistoryEventKind eventKind,
        CancellationToken ct)
        => Query(orderId, eventKind)
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .Select(x => x.PayloadJson)
            .FirstOrDefaultAsync(ct);

    public Task<string?> FindLatestPayloadByMediaId(
        Guid orderId,
        ForemanHistoryEventKind eventKind,
        string mediaId,
        CancellationToken ct)
        => Query(orderId, eventKind)
            .Where(x => x.MediaId == mediaId)
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .Select(x => x.PayloadJson)
            .FirstOrDefaultAsync(ct);

    public async Task<IReadOnlyList<ForemanHistoryPayloadEntry>> FindPayloads(
        Guid orderId,
        ForemanHistoryEventKind eventKind,
        CancellationToken ct)
        => await Query(orderId, eventKind)
            .Where(x => x.PayloadJson != null)
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .Select(x => new ForemanHistoryPayloadEntry(x.Id, x.OccurredAt, x.PayloadJson!))
            .ToListAsync(ct);

    public async Task<IReadOnlyList<ForemanHistoryEventPayloadEntry>> FindEventPayloads(
        Guid orderId,
        IReadOnlyCollection<ForemanHistoryEventKind> eventKinds,
        CancellationToken ct)
    {
        if (eventKinds.Count == 0)
            return [];

        var eventTypes = eventKinds
            .Select(ForemanHistoryEventKindPersistenceMapper.ToWire)
            .ToArray();

        var entries = await _db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == orderId && eventTypes.Contains(x.EventType))
            .OrderBy(x => x.OccurredAt)
            .ThenBy(x => x.Id)
            .Select(x => new { x.Id, x.OccurredAt, x.EventType, x.ActorRole, x.PayloadJson })
            .ToListAsync(ct);

        return entries
            .Select(entry => ForemanHistoryEventKindPersistenceMapper.TryParse(entry.EventType, out var eventKind)
                ? new ForemanHistoryEventPayloadEntry(
                    entry.Id,
                    entry.OccurredAt,
                    eventKind,
                    entry.ActorRole,
                    entry.PayloadJson)
                : null)
            .Where(entry => entry is not null)
            .Select(entry => entry!)
            .ToList();
    }

    public async Task<IReadOnlyList<ForemanHistoryOrderEventPayloadEntry>> FindEventPayloads(
        IReadOnlyCollection<Guid> orderIds,
        ForemanHistoryEventKind eventKind,
        CancellationToken ct)
    {
        if (orderIds.Count == 0)
            return [];

        var eventType = ForemanHistoryEventKindPersistenceMapper.ToWire(eventKind);

        return await _db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => orderIds.Contains(x.OrderId) && x.EventType == eventType)
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .Select(x => new ForemanHistoryOrderEventPayloadEntry(
                x.Id,
                x.OrderId,
                x.OccurredAt,
                eventKind,
                x.ActorRole,
                x.PayloadJson))
            .ToListAsync(ct);
    }

    public async Task<ForemanHistoryEventPayloadEntry?> FindLatestEventPayload(
        Guid orderId,
        IReadOnlyCollection<ForemanHistoryEventKind> eventKinds,
        CancellationToken ct)
    {
        if (eventKinds.Count == 0)
            return null;

        var eventTypes = eventKinds
            .Select(ForemanHistoryEventKindPersistenceMapper.ToWire)
            .ToArray();

        var entry = await _db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == orderId && eventTypes.Contains(x.EventType))
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .Select(x => new { x.Id, x.OccurredAt, x.EventType, x.ActorRole, x.PayloadJson })
            .FirstOrDefaultAsync(ct);

        if (entry is null || !ForemanHistoryEventKindPersistenceMapper.TryParse(entry.EventType, out var eventKind))
            return null;

        return new ForemanHistoryEventPayloadEntry(
            entry.Id,
            entry.OccurredAt,
            eventKind,
            entry.ActorRole,
            entry.PayloadJson);
    }

    public async Task<IReadOnlyDictionary<Guid, int>> CountByOrderIds(
        IReadOnlyCollection<Guid> orderIds,
        ForemanHistoryEventKind eventKind,
        CancellationToken ct)
    {
        if (orderIds.Count == 0)
            return new Dictionary<Guid, int>();

        var eventType = ForemanHistoryEventKindPersistenceMapper.ToWire(eventKind);

        return await _db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => orderIds.Contains(x.OrderId) && x.EventType == eventType)
            .GroupBy(x => x.OrderId)
            .Select(group => new { OrderId = group.Key, Count = group.Count() })
            .ToDictionaryAsync(x => x.OrderId, x => x.Count, ct);
    }

    public async Task<IReadOnlyList<ForemanHistoryPayloadEntry>> FindPayloadsByObjectId(
        Guid orderId,
        ForemanHistoryEventKind eventKind,
        string objectId,
        CancellationToken ct)
        => await Query(orderId, eventKind)
            .Where(x => x.ObjectId == objectId && x.PayloadJson != null)
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .Select(x => new ForemanHistoryPayloadEntry(x.Id, x.OccurredAt, x.PayloadJson!))
            .ToListAsync(ct);

    private IQueryable<OrderV2HistoryEntryEntity> Query(Guid orderId, ForemanHistoryEventKind eventKind)
    {
        var eventType = ForemanHistoryEventKindPersistenceMapper.ToWire(eventKind);
        return _db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == orderId && x.EventType == eventType);
    }

    private IQueryable<OrderV2ForemanMutationLogEntity> MutationLogQuery(Guid orderId, ForemanHistoryEventKind eventKind)
    {
        var eventType = ForemanHistoryEventKindPersistenceMapper.ToWire(eventKind);
        return _db.Set<OrderV2ForemanMutationLogEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == orderId && x.EventType == eventType);
    }

    private bool HasPendingMutationLog(Guid orderId, string eventType, string mutationId)
        => _db.Set<OrderV2ForemanMutationLogEntity>()
            .Local
            .Any(x => x.OrderId == orderId
                      && x.EventType == eventType
                      && x.MutationId == mutationId);
}
