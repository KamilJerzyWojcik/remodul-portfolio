using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Application.Ports;

public interface IOrderStageDataReader
{
    Task<OrderStageDataSnapshot?> GetSnapshot(Guid orderId, CancellationToken ct);
}

public sealed record OrderStageDataSnapshot(
    Guid OrderId,
    OrderFormStage FormStage,
    OrderStatus BusinessStatus,
    bool ExceptionMode,
    bool Penalty72hApplied);
