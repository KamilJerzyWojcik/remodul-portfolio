using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;

namespace Remodul.Orders.Application.Ports;

public interface IOrdersWorkforceQueryPort
{
    Task<OrdersUseCaseResult> ListWorkers(OrdersActorContext actor, bool? includeInactive, CancellationToken ct);
    Task<OrdersUseCaseResult> ListOwnWorkers(OrdersActorContext actor, bool? includeInactive, CancellationToken ct);
    Task<OrdersUseCaseResult> ListOrderWorkers(Guid orderId, OrdersActorContext actor, CancellationToken ct);
}
