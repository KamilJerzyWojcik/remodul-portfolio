namespace Remodul.Orders.Infrastructure.OrdersV2;

public sealed class OrderV2ExceptionDecisionEntity
{
    public Guid Id { get; set; }
    public Guid OrderId { get; set; }
    public string Decision { get; set; } = string.Empty;
    public Guid DecidedByAccountId { get; set; }
    public string DecidedByRole { get; set; } = string.Empty;
    public string? Reason { get; set; }
    public DateTimeOffset DecidedAt { get; set; }
}
