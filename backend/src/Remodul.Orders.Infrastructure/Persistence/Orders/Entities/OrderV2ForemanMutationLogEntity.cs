namespace Remodul.Orders.Infrastructure.OrdersV2;

public sealed class OrderV2ForemanMutationLogEntity
{
    public Guid Id { get; set; }
    public Guid OrderId { get; set; }
    public string EventType { get; set; } = string.Empty;
    public string MutationId { get; set; } = string.Empty;
    public Guid HistoryEntryId { get; set; }
    public DateTimeOffset OccurredAt { get; set; }
}
