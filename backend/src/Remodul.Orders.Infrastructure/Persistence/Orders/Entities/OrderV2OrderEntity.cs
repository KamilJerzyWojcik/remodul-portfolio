namespace Remodul.Orders.Infrastructure.OrdersV2;

public sealed class OrderV2OrderEntity
{
    public Guid Id { get; set; }
    public string OrderNumber { get; set; } = string.Empty;
    public string OrderType { get; set; } = string.Empty;
    public string? Location { get; set; }
    public Guid ClientAccountId { get; set; }
    public Guid ContractorAccountId { get; set; }
    public Guid? CreatedBySpecialistAccountId { get; set; }
    public Guid PartnerId { get; set; }
    public DateOnly ExecutionDate { get; set; }
    public string FormStage { get; set; } = string.Empty;
    public string BusinessStatus { get; set; } = string.Empty;
    public bool ExceptionMode { get; set; }
    public string? ExceptionJustification { get; set; }
    public bool Penalty72hApplied { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
    public DateTimeOffset? UpdatedAt { get; set; }
}
