using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;

namespace Remodul.Orders.Application.Ports;

public interface IOrderCoordinatorTimelineReadPort
{
    Task<OrdersUseCaseResult> GetCoordinatorTimeline(
        Guid orderId,
        OrdersActorContext actor,
        CancellationToken ct);
}
