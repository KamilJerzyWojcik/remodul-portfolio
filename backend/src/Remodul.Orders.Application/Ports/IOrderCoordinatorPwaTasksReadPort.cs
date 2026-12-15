using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;

namespace Remodul.Orders.Application.Ports;

public interface IOrderCoordinatorPwaTasksReadPort
{
    Task<OrdersUseCaseResult> ListCoordinatorTasks(OrdersActorContext actor, CancellationToken ct);

    Task<OrdersUseCaseResult> GetCoordinatorTaskDetails(Guid orderId, OrdersActorContext actor, CancellationToken ct);
}
