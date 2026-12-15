namespace Remodul.Orders.Application.Ports;

public interface IOrdersCoreHistoryRepository
{
    Task<IReadOnlyList<string>> ListEventTypes(Guid orderId, CancellationToken ct);
}
