using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;

namespace Remodul.Orders.Application.Ports;

public interface IOrderHistoryReadPort
{
    Task<OrdersUseCaseResult> GetOrderHistory(
        Guid orderId,
        OrdersActorContext actor,
        CancellationToken ct);
}
