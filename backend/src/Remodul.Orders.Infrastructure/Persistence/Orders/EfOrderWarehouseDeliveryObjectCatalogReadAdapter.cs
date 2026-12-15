using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class EfOrderWarehouseDeliveryObjectCatalogReadAdapter : IOrderWarehouseDeliveryObjectCatalogReadPort
{
    public Task<OrdersUseCaseResult> GetCatalog(OrdersActorContext actor, CancellationToken ct)
        => Task.FromResult<OrdersUseCaseResult>(
            new OrdersUseCaseResult.Success(OrdersWarehouseDeliveryObjectCatalog.Items));
}
