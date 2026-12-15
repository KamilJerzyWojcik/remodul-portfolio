using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class EfForemanPwaTasksReadAdapter(ForemanPwaTasksQueryHandlerEf handler)
    : IOrderForemanPwaTasksReadPort
{
    private readonly ForemanPwaTasksQueryHandlerEf _handler = handler;

    public Task<OrdersUseCaseResult> ListForemanTasks(OrdersActorContext actor, CancellationToken ct)
        => _handler.List(actor, ct);

    public Task<OrdersUseCaseResult> GetForemanTask(Guid orderId, OrdersActorContext actor, CancellationToken ct)
        => _handler.Get(orderId, actor, ct);
}
