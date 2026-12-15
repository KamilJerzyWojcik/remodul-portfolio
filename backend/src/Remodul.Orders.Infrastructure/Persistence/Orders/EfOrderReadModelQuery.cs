using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class EfOrderReadModelQuery(
    IOrderDetailsReadPort detailsReadPort,
    IOrderHistoryReadPort historyReadPort,
    IOrdersListReadPort listReadPort)
    : IOrderReadModelQuery
{
    private readonly IOrderDetailsReadPort _detailsReadPort = detailsReadPort;
    private readonly IOrderHistoryReadPort _historyReadPort = historyReadPort;
    private readonly IOrdersListReadPort _listReadPort = listReadPort;

    public Task<OrdersUseCaseResult> GetOrder(
        Guid orderId,
        OrdersActorContext actor,
        CancellationToken ct)
        => _detailsReadPort.GetOrder(orderId, actor, ct);

    public Task<OrdersUseCaseResult> GetOrderHistory(
        Guid orderId,
        OrdersActorContext actor,
        CancellationToken ct)
        => _historyReadPort.GetOrderHistory(orderId, actor, ct);

    public Task<OrdersUseCaseResult> ListOrders(
        OrdersActorContext actor,
        string? status,
        bool? requiresAction,
        CancellationToken ct)
        => _listReadPort.ListOrders(actor, status, requiresAction, ct);
}


