using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Application.Ports;

public interface IOrderExceptionDecisionPort
{
    Task<OrdersUseCaseResult> DecideException(
        Guid orderId,
        OrderExceptionDecision decision,
        string? reason,
        OrdersActorContext actor,
        CancellationToken ct);
}
