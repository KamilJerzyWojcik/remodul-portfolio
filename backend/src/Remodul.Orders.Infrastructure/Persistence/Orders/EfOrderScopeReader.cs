using Microsoft.EntityFrameworkCore;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class EfOrderScopeReader(
    DbContext db,
    OrdersReadScopeService scopeService) : IOrderScopeReader
{
    private readonly DbContext _db = db;
    private readonly OrdersReadScopeService _scopeService = scopeService;

    public async Task<bool> IsOrderInActorScope(
        OrdersActorContext actor,
        Guid orderId,
        CancellationToken ct)
    {
        var order = await _db.Set<OrderV2OrderEntity>()
            .AsNoTracking()
            .SingleOrDefaultAsync(x => x.Id == orderId, ct);

        return order is not null && await _scopeService.IsOrderInActorScope(actor, order, ct);
    }
}
