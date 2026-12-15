using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Application.UseCases.Common;

namespace Remodul.Orders.Application.Ports;

public interface IOrderReadModelQuery
{
    Task<OrdersUseCaseResult> GetOrder(
        Guid orderId,
        OrdersActorContext actor,
        CancellationToken ct);

    Task<OrdersUseCaseResult> GetOrderHistory(
        Guid orderId,
        OrdersActorContext actor,
        CancellationToken ct);

    Task<OrdersUseCaseResult> ListOrders(
        OrdersActorContext actor,
        string? status,
        bool? requiresAction,
        CancellationToken ct);
}
