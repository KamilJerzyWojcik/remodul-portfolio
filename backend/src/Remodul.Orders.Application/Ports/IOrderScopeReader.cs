using Remodul.Orders.Application.UseCases.Common;

namespace Remodul.Orders.Application.Ports;

public interface IOrderScopeReader
{
    Task<bool> IsOrderInActorScope(
        OrdersActorContext actor,
        Guid orderId,
        CancellationToken ct);
}
