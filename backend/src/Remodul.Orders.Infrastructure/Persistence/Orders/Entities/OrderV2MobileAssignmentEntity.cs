namespace Remodul.Orders.Infrastructure.OrdersV2;

public sealed class OrderV2MobileAssignmentEntity
{
    public Guid Id { get; set; }
    public Guid OrderId { get; set; }
    public Guid ContractorAccountId { get; set; }
    public string AssignmentType { get; set; } = string.Empty;
    public Guid? SubcontractorId { get; set; }
    public Guid? WorkerId { get; set; }
    public DateTimeOffset AssignedAt { get; set; }
}
