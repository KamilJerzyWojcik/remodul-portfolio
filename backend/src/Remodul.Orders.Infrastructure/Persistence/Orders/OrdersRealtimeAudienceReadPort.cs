using Microsoft.EntityFrameworkCore;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class OrdersRealtimeAudienceReadPort(
    DbContext db,
    OrdersReadScopeService ordersReadScopeService) : IOrdersRealtimeAudienceReadPort
{
    private readonly DbContext _db = db;
    private readonly OrdersReadScopeService _ordersReadScopeService = ordersReadScopeService;

    public async Task<Guid?> ResolveCurrentWorkerId(OrdersActorContext actor, CancellationToken ct)
    {
        if (actor.Role != Domain.Workflow.OrdersRole.Pracownik)
            return null;

        var worker = await _ordersReadScopeService.ResolveCurrentWorker(actor, ct);
        return worker?.Id;
    }

    public async Task<IReadOnlyList<Guid>> ListAssignedWorkerIds(Guid orderId, CancellationToken ct)
    {
        return await _db.Set<OrderV2MobileAssignmentEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == orderId && x.AssignmentType == "Worker" && x.WorkerId != null)
            .Select(x => x.WorkerId!.Value)
            .Distinct()
            .ToListAsync(ct);
    }

    public async Task<string?> ResolveCurrentActorInboxGroup(OrdersActorContext actor, CancellationToken ct)
    {
        if (actor.Role == Domain.Workflow.OrdersRole.Pracownik)
        {
            var workerId = await ResolveCurrentWorkerId(actor, ct);
            return workerId.HasValue ? OrdersRealtimeAudienceGroups.ForWorker(workerId.Value) : null;
        }

        if (actor.Role == Domain.Workflow.OrdersRole.Podwykonawca)
        {
            var subcontractor = await _ordersReadScopeService.ResolveCurrentSubcontractor(actor, ct);
            return subcontractor is not null ? OrdersRealtimeAudienceGroups.ForSubcontractor(subcontractor.Id) : null;
        }

        if (actor.Role == Domain.Workflow.OrdersRole.Partner)
            return OrdersRealtimeAudienceGroups.ForPartner(actor.AccountId);

        if (actor.Role == Domain.Workflow.OrdersRole.Magazynier)
            return OrdersRealtimeAudienceGroups.ForWarehouseman(actor.AccountId);

        if (actor.Role == Domain.Workflow.OrdersRole.Koordynator)
            return OrdersRealtimeAudienceGroups.ForCoordinatorTenant(actor.TenantAccountId);

        return null;
    }

    public async Task<IReadOnlyList<string>> ListActorInboxGroups(Guid orderId, CancellationToken ct)
    {
        var groups = (await ListAssignedWorkerIds(orderId, ct))
            .Select(OrdersRealtimeAudienceGroups.ForWorker)
            .ToList();

        var orderAudience = await _db.Set<OrderV2OrderEntity>()
            .AsNoTracking()
            .Where(x => x.Id == orderId)
            .Select(x => new { x.PartnerId, x.ContractorAccountId })
            .SingleOrDefaultAsync(ct);

        if (orderAudience is not null)
        {
            if (orderAudience.PartnerId != Guid.Empty)
                groups.Add(OrdersRealtimeAudienceGroups.ForPartner(orderAudience.PartnerId));

            if (orderAudience.ContractorAccountId != Guid.Empty)
                groups.Add(OrdersRealtimeAudienceGroups.ForCoordinatorTenant(orderAudience.ContractorAccountId));
        }

        var subcontractorIds = await _db.Set<OrderV2MobileAssignmentEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == orderId && x.AssignmentType == "Subcontractor" && x.SubcontractorId != null)
            .Select(x => x.SubcontractorId!.Value)
            .Distinct()
            .ToListAsync(ct);

        groups.AddRange(subcontractorIds.Select(OrdersRealtimeAudienceGroups.ForSubcontractor));

        var warehousemanPayloadJson = await _db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == orderId && x.EventType == "TechnicalDataUpdated")
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .Select(x => x.PayloadJson)
            .FirstOrDefaultAsync(ct);
        var warehousemanAccountId = OrdersV2PayloadRules.ReadPayloadGuid(
            OrdersV2PayloadRules.ParsePayload(warehousemanPayloadJson),
            "warehousemanId");

        if (warehousemanAccountId.HasValue)
            groups.Add(OrdersRealtimeAudienceGroups.ForWarehouseman(warehousemanAccountId.Value));

        return groups
            .Distinct(StringComparer.Ordinal)
            .ToList();
    }
}
