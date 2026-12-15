using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class EfWarehousemanPwaTasksReadAdapter(WarehousemanPwaTasksQueryHandlerEf handler)
    : IOrderWarehousemanPwaTasksReadPort
{
    private readonly WarehousemanPwaTasksQueryHandlerEf _handler = handler;

    public Task<OrdersUseCaseResult> ListWarehousemanTasks(OrdersActorContext actor, CancellationToken ct)
        => _handler.List(actor, ct);

    public Task<OrdersUseCaseResult> GetWarehousemanTaskDetails(Guid orderId, OrdersActorContext actor, CancellationToken ct)
        => _handler.Get(orderId, actor, ct);
}
