using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Application.Ports;

public interface IOrderTransitionPort
{
    Task<OrdersUseCaseResult> TransitionOrderStatus(
        Guid orderId,
        OrderTransitionAction transitionAction,
        OrdersActorContext actor,
        CancellationToken ct);
}
