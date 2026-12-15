using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;

namespace Remodul.Orders.Application.Ports;

public interface IOrderForemanPwaTasksReadPort
{
    Task<OrdersUseCaseResult> ListForemanTasks(OrdersActorContext actor, CancellationToken ct);

    Task<OrdersUseCaseResult> GetForemanTask(Guid orderId, OrdersActorContext actor, CancellationToken ct);
}
