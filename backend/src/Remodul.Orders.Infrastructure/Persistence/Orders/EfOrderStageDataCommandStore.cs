using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.StageData;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class EfOrderStageDataCommandStore(
    DbContext db,
    OrdersReadScopeService scopeService)
    : IOrderStageDataCommandStore
{
    private readonly DbContext _db = db;
    private readonly OrdersReadScopeService _scopeService = scopeService;
    private readonly Dictionary<Guid, OrderV2OrderEntity> _loadedOrders = [];

    public async Task<OrderStageDataOrder?> LoadOrder(Guid orderId, CancellationToken ct)
    {
        var order = await _db.Set<OrderV2OrderEntity>().SingleOrDefaultAsync(x => x.Id == orderId, ct);
        if (order is null)
            return null;

        _loadedOrders[order.Id] = order;
        return ToSnapshot(order);
    }

    public async Task<bool> IsOrderInActorScope(OrdersActorContext actor, Guid orderId, CancellationToken ct)
    {
        var order = await GetTrackedOrder(orderId, ct);
        return await _scopeService.IsOrderInActorScope(actor, order, ct);
    }

    public async Task<OrderStageDataHistoryEntry?> GetLatestHistoryEntry(
        Guid orderId,
        OrderStageDataHistoryEventKind eventKind,
        CancellationToken ct)
    {
        var eventType = OrderStageDataHistoryEventKindMapper.ToWire(eventKind);
        return await _db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == orderId && x.EventType == eventType)
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .Select(x => new OrderStageDataHistoryEntry(x.Id, x.OccurredAt, x.PayloadJson))
            .FirstOrDefaultAsync(ct);
    }

    public async Task<OrderStageDataWarehousemanCandidate?> FindWarehouseman(
        Guid tenantAccountId,
        Guid warehousemanAccountId,
        CancellationToken ct)
        => await (
            from profile in _db.Set<OrderV2ActorProfileEntity>().AsNoTracking()
            join contact in _db.Set<OrderV2WarehousemanContactEntity>().AsNoTracking()
                on profile.AccountId equals contact.AccountId
            where profile.AccountId == warehousemanAccountId
                && profile.TenantAccountId == tenantAccountId
                && profile.OrdersRole == "Magazynier"
                && profile.IsActive
                && contact.TenantAccountId == tenantAccountId
                && contact.IsActive
            select new OrderStageDataWarehousemanCandidate(
                profile.AccountId,
                contact.FirstName,
                contact.LastName))
            .SingleOrDefaultAsync(ct);

    public async Task<bool> ClearWarehouseDeliveryObjects(Guid orderId, Guid contractorAccountId, CancellationToken ct)
    {
        var existingObjects = await _db.Set<OrderV2WarehouseDeliveryObjectEntity>()
            .Where(x => x.OrderId == orderId && x.ContractorAccountId == contractorAccountId)
            .ToListAsync(ct);

        foreach (var existingEntity in existingObjects)
            _db.Set<OrderV2WarehouseDeliveryObjectEntity>().Remove(existingEntity);

        return existingObjects.Count > 0;
    }

    public Guid AppendHistory(
        Guid orderId,
        OrdersActorContext actor,
        OrderStageDataHistoryEventKind eventKind,
        object? payload = null)
    {
        var historyId = Guid.NewGuid();
        _db.Set<OrderV2HistoryEntryEntity>().Add(new OrderV2HistoryEntryEntity
        {
            Id = historyId,
            OrderId = orderId,
            OccurredAt = DateTimeOffset.UtcNow,
            EventType = OrderStageDataHistoryEventKindMapper.ToWire(eventKind),
            ActorRole = actor.RoleWire,
            ActorAccountId = actor.AccountId,
            PayloadJson = payload is null ? null : JsonSerializer.Serialize(payload),
        });
        return historyId;
    }

    public async Task<OrderStageDataSubcontractorAssignment?> FindSubcontractorAssignment(
        Guid orderId,
        Guid contractorAccountId,
        CancellationToken ct)
        => await _db.Set<OrderV2SubcontractorAssignmentEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == orderId && x.ContractorAccountId == contractorAccountId)
            .Select(x => new OrderStageDataSubcontractorAssignment(x.SubcontractorId))
            .SingleOrDefaultAsync(ct);

    public Task<bool> ActiveSubcontractorExists(
        Guid contractorAccountId,
        Guid subcontractorId,
        CancellationToken ct)
        => _db.Set<OrderV2SubcontractorEntity>()
            .AsNoTracking()
            .AnyAsync(
                x => x.Id == subcontractorId
                    && x.ContractorAccountId == contractorAccountId
                    && x.IsActive,
                ct);

    public async Task<IReadOnlyList<OrderStageDataWorkerCandidate>> FindActiveOwnWorkers(
        Guid contractorAccountId,
        IReadOnlyCollection<Guid> workerIds,
        CancellationToken ct)
        => await _db.Set<OrderV2WorkerEntity>()
            .AsNoTracking()
            .Where(x =>
                x.ContractorAccountId == contractorAccountId
                && x.SubcontractorId == null
                && x.IsActive
                && workerIds.Contains(x.Id))
            .Select(x => new OrderStageDataWorkerCandidate(x.Id, x.FirstName, x.LastName))
            .ToListAsync(ct);

    public Task<Guid?> GetCurrentForemanWorkerId(Guid orderId, Guid contractorAccountId, CancellationToken ct)
        => _db.Set<OrderV2MobileAssignmentEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == orderId
                        && x.ContractorAccountId == contractorAccountId
                        && x.AssignmentType == "Worker")
            .Select(x => x.WorkerId)
            .SingleOrDefaultAsync(ct);

    public async Task UpsertWorkerMobileAssignment(
        Guid orderId,
        Guid contractorAccountId,
        Guid workerId,
        DateTimeOffset assignedAt,
        CancellationToken ct)
    {
        var existing = await _db.Set<OrderV2MobileAssignmentEntity>()
            .SingleOrDefaultAsync(x => x.OrderId == orderId && x.ContractorAccountId == contractorAccountId, ct);

        if (existing is null)
        {
            _db.Set<OrderV2MobileAssignmentEntity>().Add(new OrderV2MobileAssignmentEntity
            {
                Id = Guid.NewGuid(),
                OrderId = orderId,
                ContractorAccountId = contractorAccountId,
                AssignmentType = "Worker",
                SubcontractorId = null,
                WorkerId = workerId,
                AssignedAt = assignedAt,
            });
            return;
        }

        existing.AssignmentType = "Worker";
        existing.SubcontractorId = null;
        existing.WorkerId = workerId;
        existing.AssignedAt = assignedAt;
    }

    public void UpdateOrderLocation(Guid orderId, string location)
        => RequireLoadedOrder(orderId).Location = location;

    public void UpdateOrderBusinessStatus(Guid orderId, string businessStatus)
        => RequireLoadedOrder(orderId).BusinessStatus = businessStatus;

    public void UpdateOrderFormStage(Guid orderId, string formStage, DateTimeOffset updatedAt)
    {
        var order = RequireLoadedOrder(orderId);
        order.FormStage = formStage;
        order.UpdatedAt = updatedAt;
    }

    public Task SaveChanges(CancellationToken ct)
        => _db.SaveChangesAsync(ct);

    private async Task<OrderV2OrderEntity> GetTrackedOrder(Guid orderId, CancellationToken ct)
    {
        if (_loadedOrders.TryGetValue(orderId, out var tracked))
            return tracked;

        var order = await _db.Set<OrderV2OrderEntity>().SingleAsync(x => x.Id == orderId, ct);
        _loadedOrders[order.Id] = order;
        return order;
    }

    private OrderV2OrderEntity RequireLoadedOrder(Guid orderId)
        => _loadedOrders.TryGetValue(orderId, out var order)
            ? order
            : throw new InvalidOperationException("Order must be loaded before stage-data mutation.");

    private static OrderStageDataOrder ToSnapshot(OrderV2OrderEntity order)
        => new(
            order.Id,
            order.ClientAccountId,
            order.ContractorAccountId,
            order.PartnerId,
            order.BusinessStatus);
}
