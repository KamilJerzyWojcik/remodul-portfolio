namespace Remodul.Orders.Infrastructure.OrdersV2;

public sealed class OrderV2WarehouseDeliveryObjectEntity
{
    public Guid Id { get; set; }
    public Guid OrderId { get; set; }
    public Guid ContractorAccountId { get; set; }
    public string Name { get; set; } = string.Empty;
    public string Tag { get; set; } = string.Empty;
    public string Status { get; set; } = string.Empty;
    public bool TransportToWarehouse { get; set; } = true;
    public int Sequence { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
    public DateTimeOffset? UpdatedAt { get; set; }
    public string CreatedByRole { get; set; } = "specialist";
}
