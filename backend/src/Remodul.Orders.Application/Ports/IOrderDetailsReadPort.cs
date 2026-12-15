using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;

namespace Remodul.Orders.Application.Ports;

public interface IOrderDetailsReadPort
{
    Task<OrdersUseCaseResult> GetOrder(
        Guid orderId,
        OrdersActorContext actor,
        CancellationToken ct);

    Task<OrdersUseCaseResult> GetWarehousemanObjectDetail(
        Guid orderId,
        Guid objectId,
        OrdersActorContext actor,
        CancellationToken ct);

    Task<OrdersUseCaseResult> GetPartnerView(
        Guid orderId,
        OrdersActorContext actor,
        CancellationToken ct);
}
