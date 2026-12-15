namespace Remodul.Orders.Infrastructure.OrdersV2;

public sealed class OrderV2HistoryEntryEntity
{
    public Guid Id { get; set; }
    public Guid OrderId { get; set; }
    public DateTimeOffset OccurredAt { get; set; }
    public string EventType { get; set; } = string.Empty;
    public string ActorRole { get; set; } = string.Empty;
    public Guid? ActorAccountId { get; set; }
    public string? PayloadJson { get; set; }
    public string? MutationId { get; set; }
    public string? MediaId { get; set; }
    public string? RequestId { get; set; }
    public string? SyncRefId { get; set; }
    public string? ObjectId { get; set; }
}
