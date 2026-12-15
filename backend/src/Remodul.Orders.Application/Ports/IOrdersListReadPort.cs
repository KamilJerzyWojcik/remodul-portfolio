using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;

namespace Remodul.Orders.Application.Ports;

public interface IOrdersListReadPort
{
    Task<OrdersUseCaseResult> ListOrders(
        OrdersActorContext actor,
        string? status,
        bool? requiresAction,
        CancellationToken ct);
}
