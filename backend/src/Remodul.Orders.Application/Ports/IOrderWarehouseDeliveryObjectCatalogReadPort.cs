using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;

namespace Remodul.Orders.Application.Ports;

public interface IOrderWarehouseDeliveryObjectCatalogReadPort
{
    Task<OrdersUseCaseResult> GetCatalog(OrdersActorContext actor, CancellationToken ct);
}
