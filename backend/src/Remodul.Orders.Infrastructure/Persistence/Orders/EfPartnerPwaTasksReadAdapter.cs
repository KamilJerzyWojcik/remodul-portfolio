using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class EfPartnerPwaTasksReadAdapter(PartnerPwaTasksQueryHandlerEf handler)
    : IOrderPartnerPwaTasksReadPort
{
    private readonly PartnerPwaTasksQueryHandlerEf _handler = handler;

    public Task<OrdersUseCaseResult> ListPartnerTasks(OrdersActorContext actor, CancellationToken ct)
        => _handler.List(actor, ct);
}
