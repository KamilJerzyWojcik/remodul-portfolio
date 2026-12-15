using Microsoft.EntityFrameworkCore;
using Remodul.Iam.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class OrdersReadScopeService(
    DbContext db,
    IIamOrdersAccountManagementPort iamOrdersAccountManagementPort,
    WarehousemanTaskStateReader warehousemanTaskStateReader)
{
    private readonly DbContext _db = db;
    private readonly IIamOrdersAccountManagementPort _iamOrdersAccountManagementPort = iamOrdersAccountManagementPort;
    private readonly WarehousemanTaskStateReader _warehousemanTaskStateReader = warehousemanTaskStateReader;

    public async Task<IQueryable<OrderV2OrderEntity>> BuildScopedOrdersQuery(OrdersActorContext actor, CancellationToken ct)
    {
        var query = _db.Set<OrderV2OrderEntity>().AsNoTracking().AsQueryable();

        if (actor.Role == OrdersRole.Klient)
            return query.Where(x => x.ClientAccountId == actor.TenantAccountId);

        if (actor.Role == OrdersRole.Specjalista)
            return query.Where(x => x.ClientAccountId == actor.TenantAccountId
                                    && (x.CreatedBySpecialistAccountId == actor.AccountId
                                        || x.CreatedBySpecialistAccountId == null));

        if (actor.Role == OrdersRole.Partner)
        {
            var actorPartnerScope = await _db.Set<OrderV2ActorProfileEntity>().AsNoTracking().AnyAsync(
                x => x.AccountId == actor.AccountId
                     && x.OrdersRole == "Partner"
                     && x.TenantAccountId == actor.TenantAccountId
                     && x.IsActive,
                ct);
            if (!actorPartnerScope)
                return query.Where(_ => false);

            return query.Where(x => x.ClientAccountId == actor.TenantAccountId && x.PartnerId == actor.AccountId);
        }

        if (actor.Role == OrdersRole.Podwykonawca)
        {
            var subcontractor = await ResolveCurrentSubcontractor(actor, ct);
            if (subcontractor is null)
                return query.Where(_ => false);

            query =
                from order in query
                join assignment in _db.Set<OrderV2MobileAssignmentEntity>().AsNoTracking() on order.Id equals assignment.OrderId
                where assignment.ContractorAccountId == actor.TenantAccountId
                      && assignment.AssignmentType == "Subcontractor"
                      && assignment.SubcontractorId == subcontractor.Id
                select order;

            return query;
        }

        if (actor.Role == OrdersRole.Pracownik)
        {
            var worker = await ResolveCurrentWorker(actor, ct);
            if (worker is null)
                return query.Where(_ => false);

            query = query.Where(
                order => order.BusinessStatus == "WRealizacji"
                         || order.BusinessStatus == "WystawianieFaktury"
                         || order.BusinessStatus == "FakturaWystawiona"
                         || order.BusinessStatus == "Zamkniete"
                         || order.BusinessStatus == "Odwolane");

            query =
                from order in query
                join assignment in _db.Set<OrderV2MobileAssignmentEntity>().AsNoTracking() on order.Id equals assignment.OrderId
                where assignment.ContractorAccountId == actor.TenantAccountId
                      && assignment.AssignmentType == "Worker"
                      && assignment.WorkerId == worker.Id
                select order;

            return query;
        }

        if (actor.Role == OrdersRole.Magazynier)
        {
            var warehousemanScopeActive = await HasActiveWarehousemanScope(actor, ct);
            if (!warehousemanScopeActive)
                return query.Where(_ => false);

            var tenantCurrentOrderIds = await query
                .Where(order => order.ClientAccountId == actor.TenantAccountId
                                && (order.BusinessStatus == "Gotowe72h"
                                    || order.BusinessStatus == "Kara72h"
                                    || order.BusinessStatus == "WRealizacji"
                                    || order.BusinessStatus == "WystawianieFaktury"
                                    || order.BusinessStatus == "FakturaWystawiona"
                                    || order.BusinessStatus == "Zamkniete"))
                .Select(order => order.Id)
                .ToListAsync(ct);
            if (tenantCurrentOrderIds.Count == 0)
                return query.Where(_ => false);

            var technicalEntries = await _db.Set<OrderV2HistoryEntryEntity>()
                .AsNoTracking()
                .Where(x => tenantCurrentOrderIds.Contains(x.OrderId) && x.EventType == "TechnicalDataUpdated")
                .OrderByDescending(x => x.OccurredAt)
                .ThenByDescending(x => x.Id)
                .ToListAsync(ct);

            var visibleOrderIds = technicalEntries
                .GroupBy(x => x.OrderId)
                .Select(group => group.First())
                .Where(entry => IsWarehousemanAssignedToOrder(entry.PayloadJson, actor.AccountId))
                .Select(entry => entry.OrderId)
                .ToList();

            if (visibleOrderIds.Count == 0)
                return query.Where(_ => false);

            var activeVisibleOrderIds = new List<Guid>(visibleOrderIds.Count);
            foreach (var orderId in visibleOrderIds)
            {
                if (!await _warehousemanTaskStateReader.IsTaskTerminal(orderId, actor.AccountId, ct))
                {
                    activeVisibleOrderIds.Add(orderId);
                }
            }

            return activeVisibleOrderIds.Count == 0
                ? query.Where(_ => false)
                : query.Where(order => activeVisibleOrderIds.Contains(order.Id));
        }

        if (actor.Role is OrdersRole.Wykonawca or OrdersRole.Koordynator)
            return query.Where(x => x.ContractorAccountId == actor.TenantAccountId);

        return query.Where(_ => false);
    }

    public async Task<bool> IsOrderInActorScope(OrdersActorContext actor, OrderV2OrderEntity order, CancellationToken ct)
    {
        if (actor.Role == OrdersRole.Klient)
            return order.ClientAccountId == actor.TenantAccountId;

        if (actor.Role == OrdersRole.Specjalista)
            return order.ClientAccountId == actor.TenantAccountId
                   && (order.CreatedBySpecialistAccountId == actor.AccountId
                       || order.CreatedBySpecialistAccountId == null);

        if (actor.Role == OrdersRole.Partner)
        {
            var actorPartnerScope = await _db.Set<OrderV2ActorProfileEntity>().AsNoTracking().AnyAsync(
                x => x.AccountId == actor.AccountId
                     && x.OrdersRole == "Partner"
                     && x.TenantAccountId == actor.TenantAccountId
                     && x.IsActive,
                ct);
            if (!actorPartnerScope)
                return false;

            return order.ClientAccountId == actor.TenantAccountId && order.PartnerId == actor.AccountId;
        }

        if (actor.Role == OrdersRole.Podwykonawca)
        {
            var subcontractor = await ResolveCurrentSubcontractor(actor, ct);
            if (subcontractor is null)
                return false;

            return await _db.Set<OrderV2MobileAssignmentEntity>()
                .AsNoTracking()
                .AnyAsync(
                    x => x.OrderId == order.Id
                         && x.ContractorAccountId == actor.TenantAccountId
                         && x.AssignmentType == "Subcontractor"
                         && x.SubcontractorId == subcontractor.Id,
                    ct);
        }

        if (actor.Role == OrdersRole.Pracownik)
        {
            var worker = await ResolveCurrentWorker(actor, ct);
            if (worker is null)
                return false;

            if (!IsVisibleToMobileForeman(order.BusinessStatus))
                return false;

            return await _db.Set<OrderV2MobileAssignmentEntity>()
                .AsNoTracking()
                .AnyAsync(
                    x => x.OrderId == order.Id
                         && x.ContractorAccountId == actor.TenantAccountId
                         && x.AssignmentType == "Worker"
                         && x.WorkerId == worker.Id,
                    ct);
        }

        if (actor.Role == OrdersRole.Magazynier)
        {
            if (!await HasActiveWarehousemanScope(actor, ct))
                return false;

            if (order.ClientAccountId != actor.TenantAccountId || !IsVisibleToWarehouseman(order.BusinessStatus))
                return false;

            var technicalEntry = await _db.Set<OrderV2HistoryEntryEntity>()
                .AsNoTracking()
                .Where(x => x.OrderId == order.Id && x.EventType == "TechnicalDataUpdated")
                .OrderByDescending(x => x.OccurredAt)
                .ThenByDescending(x => x.Id)
                .FirstOrDefaultAsync(ct);

            if (technicalEntry is null || !IsWarehousemanAssignedToOrder(technicalEntry.PayloadJson, actor.AccountId))
                return false;

            return !await _warehousemanTaskStateReader.IsTaskCancelled(order.Id, actor.AccountId, ct);
        }

        if (actor.Role is OrdersRole.Wykonawca or OrdersRole.Koordynator)
            return order.ContractorAccountId == actor.TenantAccountId;

        return false;
    }

    private static bool IsVisibleToMobileForeman(string businessStatus)
        => businessStatus is "WRealizacji" or "WystawianieFaktury" or "FakturaWystawiona" or "Zamkniete" or "Odwolane";

    private static bool IsVisibleToWarehouseman(string businessStatus)
        => businessStatus is "Gotowe72h" or "Kara72h" or "WRealizacji" or "WystawianieFaktury" or "FakturaWystawiona" or "Zamkniete";

    private static bool IsWarehousemanAssignedToOrder(string? payloadJson, Guid accountId)
    {
        var payload = OrdersV2PayloadRules.ParsePayload(payloadJson);
        return OrdersV2PayloadRules.ReadPayloadBool(payload, "warehouseTransportRequired")
               && OrdersV2PayloadRules.ReadPayloadGuid(payload, "warehousemanId") == accountId;
    }

    private Task<bool> HasActiveWarehousemanScope(OrdersActorContext actor, CancellationToken ct)
        => _db.Set<OrderV2ActorProfileEntity>()
            .AsNoTracking()
            .AnyAsync(
                x => x.AccountId == actor.AccountId
                     && x.OrdersRole == "Magazynier"
                     && x.TenantAccountId == actor.TenantAccountId
                     && x.IsActive,
                ct);

    public async Task<OrderV2SubcontractorEntity?> ResolveCurrentSubcontractor(OrdersActorContext actor, CancellationToken ct)
    {
        var byAccountIdMatch = await _db.Set<OrderV2SubcontractorEntity>()
            .AsNoTracking()
            .SingleOrDefaultAsync(
                x => x.ContractorAccountId == actor.TenantAccountId
                     && x.AccountId == actor.AccountId
                     && x.IsActive,
                ct);
        if (byAccountIdMatch is not null)
            return byAccountIdMatch;

        var account = await _iamOrdersAccountManagementPort.GetById(actor.AccountId, ct);
        if (account is null)
            return null;

        var normalizedLogin = account.Login.Trim().ToLowerInvariant();
        var byLoginMatch = await _db.Set<OrderV2SubcontractorEntity>()
            .AsNoTracking()
            .SingleOrDefaultAsync(
                x => x.ContractorAccountId == actor.TenantAccountId
                     && x.Email == normalizedLogin
                     && x.IsActive,
                ct);

        if (byLoginMatch is not null)
            return byLoginMatch;

        var activeInTenant = await _db.Set<OrderV2SubcontractorEntity>()
            .AsNoTracking()
            .Where(x => x.ContractorAccountId == actor.TenantAccountId && x.IsActive)
            .OrderBy(x => x.LastName)
            .ThenBy(x => x.FirstName)
            .Take(2)
            .ToListAsync(ct);

        return activeInTenant.Count == 1 ? activeInTenant[0] : null;
    }

    public async Task<OrderV2WorkerEntity?> ResolveCurrentWorker(OrdersActorContext actor, CancellationToken ct)
    {
        var account = await _iamOrdersAccountManagementPort.GetById(actor.AccountId, ct);
        if (account is null)
            return null;

        var normalizedLogin = account.Login.Trim().ToLowerInvariant();
        return await _db.Set<OrderV2WorkerEntity>()
            .AsNoTracking()
            .SingleOrDefaultAsync(
                x => x.ContractorAccountId == actor.TenantAccountId
                     && x.Email == normalizedLogin
                     && x.IsActive,
                ct);
    }
}
