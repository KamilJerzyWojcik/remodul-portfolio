namespace Remodul.Orders.Infrastructure.OrdersV2;

public sealed class OrderV2ForemanWorkflowStateEntity
{
    public Guid OrderId { get; set; }
    public long Version { get; set; }
    public string CurrentStep { get; set; } = string.Empty;
    public string BeforeStatus { get; set; } = string.Empty;
    public string DuringStatus { get; set; } = string.Empty;
    public string AfterStatus { get; set; } = string.Empty;
    public string BeforeApprovalState { get; set; } = string.Empty;
    public DateTimeOffset? BeforeSubmittedAt { get; set; }
    public string? BeforeApprovedByRole { get; set; }
    public DateTimeOffset? BeforeApprovedAt { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
    public DateTimeOffset UpdatedAt { get; set; }
}
