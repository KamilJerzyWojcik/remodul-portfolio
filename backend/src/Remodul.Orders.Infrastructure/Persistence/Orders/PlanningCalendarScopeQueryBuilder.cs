using Microsoft.EntityFrameworkCore;
using Remodul.Iam.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class PlanningCalendarScopeQueryBuilder(
    DbContext db,
    IIamOrdersAccountManagementPort iamOrdersAccountManagementPort)
{
    private readonly DbContext _db = db;
    private readonly IIamOrdersAccountManagementPort _iamOrdersAccountManagementPort = iamOrdersAccountManagementPort;

    public async Task<IQueryable<OrderV2OrderEntity>> BuildScopedOrdersQuery(OrdersActorContext actor, CancellationToken ct)
    {
        var query = _db.Set<OrderV2OrderEntity>().AsNoTracking().AsQueryable();

        if (actor.Role is OrdersRole.Klient or OrdersRole.Specjalista)
            return query.Where(x => x.ClientAccountId == actor.TenantAccountId);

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
                join assignment in _db.Set<OrderV2SubcontractorAssignmentEntity>().AsNoTracking() on order.Id equals assignment.OrderId
                where assignment.ContractorAccountId == actor.TenantAccountId
                      && assignment.SubcontractorId == subcontractor.Id
                select order;

            return query;
        }

        if (actor.Role is OrdersRole.Wykonawca or OrdersRole.Koordynator or OrdersRole.Pracownik)
            return query.Where(x => x.ContractorAccountId == actor.TenantAccountId);

        return query.Where(_ => false);
    }

    private async Task<OrderV2SubcontractorEntity?> ResolveCurrentSubcontractor(OrdersActorContext actor, CancellationToken ct)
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
}
