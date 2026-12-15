using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class EfCoordinatorPwaTasksReadAdapter(CoordinatorPwaTasksQueryHandlerEf handler)
    : IOrderCoordinatorPwaTasksReadPort
{
    private readonly CoordinatorPwaTasksQueryHandlerEf _handler = handler;

    public Task<OrdersUseCaseResult> ListCoordinatorTasks(OrdersActorContext actor, CancellationToken ct)
        => _handler.List(actor, ct);

    public Task<OrdersUseCaseResult> GetCoordinatorTaskDetails(Guid orderId, OrdersActorContext actor, CancellationToken ct)
        => _handler.Get(orderId, actor, ct);
}
