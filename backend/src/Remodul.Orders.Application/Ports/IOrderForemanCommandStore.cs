using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Application.Ports;

public interface IOrderForemanCommandStore
{
    Task<ForemanOrderCommandScope?> LoadOrder(Guid orderId, CancellationToken ct);

    Task<bool> IsOrderInActorScope(OrdersActorContext actor, Guid orderId, CancellationToken ct);

    Task<OrderForemanWorkflowState> GetWorkflowState(Guid orderId, CancellationToken ct);

    void ApplyWorkflowState(Guid orderId, OrderForemanWorkflowState state, DateTimeOffset updatedAt);

    Task SaveChanges(CancellationToken ct);
}

public sealed record ForemanOrderCommandScope(
    Guid OrderId,
    Guid ClientAccountId,
    Guid ContractorAccountId,
    Guid PartnerId,
    string BusinessStatus);
