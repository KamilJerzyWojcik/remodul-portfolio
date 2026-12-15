using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;

namespace Remodul.Orders.Application.Ports;

public interface IOrderWarehousemanPwaTasksReadPort
{
    Task<OrdersUseCaseResult> ListWarehousemanTasks(OrdersActorContext actor, CancellationToken ct);

    Task<OrdersUseCaseResult> GetWarehousemanTaskDetails(Guid orderId, OrdersActorContext actor, CancellationToken ct);
}
