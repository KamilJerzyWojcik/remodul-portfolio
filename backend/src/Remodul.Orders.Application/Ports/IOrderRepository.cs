namespace Remodul.Orders.Application.Ports;

public interface IOrderRepository
{
    Task<OrderSnapshot?> GetById(Guid orderId, CancellationToken ct);
    Task Add(OrderSnapshot order, CancellationToken ct);
    Task Save(OrderSnapshot order, CancellationToken ct);
}

public sealed record OrderSnapshot(
    Guid OrderId,
    string BusinessStatus,
    string FormStage,
    bool ExceptionMode,
    string? CrewStatus);
