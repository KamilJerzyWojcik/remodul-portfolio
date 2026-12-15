namespace Remodul.Orders.Infrastructure.OrdersV2;

public sealed class OrderV2SubcontractorAssignmentEntity
{
    public Guid Id { get; set; }
    public Guid OrderId { get; set; }
    public Guid ContractorAccountId { get; set; }
    public Guid SubcontractorId { get; set; }
    public DateTimeOffset AssignedAt { get; set; }
    public string CrewStatus { get; set; } = string.Empty;
    public DateTimeOffset? CrewCompletedAt { get; set; }
}
