using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;

namespace Remodul.Orders.Application.Ports;

public interface IOrderPartnerPwaTasksReadPort
{
    Task<OrdersUseCaseResult> ListPartnerTasks(OrdersActorContext actor, CancellationToken ct);
}
