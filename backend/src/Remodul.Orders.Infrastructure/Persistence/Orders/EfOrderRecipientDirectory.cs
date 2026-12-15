using Microsoft.EntityFrameworkCore;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

/// <inheritdoc />
public sealed class EfOrderRecipientDirectory(DbContext db) : IOrderRecipientDirectory
{
    private readonly DbContext _db = db;

    public async Task<IReadOnlyList<Guid>> ResolvePartnerAccountIds(
        Guid partnerId,
        Guid tenantAccountId,
        CancellationToken ct)
    {
        if (partnerId == Guid.Empty)
            return [];

        var exists = await _db.Set<OrderV2ActorProfileEntity>()
            .AsNoTracking()
            .AnyAsync(
                x => x.AccountId == partnerId
                     && x.TenantAccountId == tenantAccountId
                     && x.OrdersRole == "Partner"
                     && x.IsActive,
                ct);

        return exists ? [partnerId] : [];
    }

    public async Task<IReadOnlyList<Guid>> ResolveCoordinatorAccountIds(
        Guid contractorAccountId,
        CancellationToken ct)
        => await _db.Set<OrderV2ActorProfileEntity>()
            .AsNoTracking()
            .Where(x => x.TenantAccountId == contractorAccountId
                        && x.OrdersRole == "Koordynator"
                        && x.IsActive)
            .Select(x => x.AccountId)
            .Distinct()
            .ToListAsync(ct);

    public async Task<bool> IsActiveWarehouseman(
        Guid warehousemanId,
        Guid tenantAccountId,
        CancellationToken ct)
    {
        if (warehousemanId == Guid.Empty)
            return false;

        return await _db.Set<OrderV2ActorProfileEntity>()
            .AsNoTracking()
            .AnyAsync(
                x => x.AccountId == warehousemanId
                     && x.TenantAccountId == tenantAccountId
                     && x.OrdersRole == "Magazynier"
                     && x.IsActive,
                ct);
    }
}
