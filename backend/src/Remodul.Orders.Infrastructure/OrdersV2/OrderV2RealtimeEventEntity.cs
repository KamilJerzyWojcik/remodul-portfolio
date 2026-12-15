namespace Remodul.Orders.Infrastructure.OrdersV2;

public sealed class OrderV2RealtimeEventEntity
{
    public long Id { get; set; }
    public Guid OrderId { get; set; }
    public string ChangeKind { get; set; } = string.Empty;
    public long? WorkflowVersion { get; set; }
    public string? WorkDocumentationFingerprint { get; set; }
    public DateTimeOffset OccurredAtUtc { get; set; }

    /// <summary>
    /// JSON array of account ids that should receive this event, denormalized at enqueue time
    /// from the order aggregate (Z3). Empty array (<c>[]</c>) when no explicit audience was captured.
    /// </summary>
    public string AudienceAccountIdsJson { get; set; } = "[]";
}
