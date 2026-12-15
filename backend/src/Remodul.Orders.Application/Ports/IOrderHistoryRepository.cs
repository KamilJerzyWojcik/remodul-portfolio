namespace Remodul.Orders.Application.Ports;

public interface IOrderHistoryRepository
{
    Task AddEvent(OrderHistoryEvent entry, CancellationToken ct);
    Task<IReadOnlyList<OrderHistoryEvent>> ListForOrder(Guid orderId, CancellationToken ct);
}

public sealed record OrderHistoryEvent(
    Guid OrderId,
    string EventType,
    string ActorRole,
    string? Note,
    DateTimeOffset CreatedAt);
