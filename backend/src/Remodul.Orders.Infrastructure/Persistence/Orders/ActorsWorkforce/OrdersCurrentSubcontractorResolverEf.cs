using Microsoft.EntityFrameworkCore;
using Remodul.Iam.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class OrdersCurrentSubcontractorResolverEf(
    DbContext db,
    IIamOrdersAccountManagementPort iamOrdersAccountManagementPort)
{
    private readonly DbContext _db = db;
    private readonly IIamOrdersAccountManagementPort _iamOrdersAccountManagementPort = iamOrdersAccountManagementPort;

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
}
