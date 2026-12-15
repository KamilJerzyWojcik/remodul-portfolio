namespace Remodul.Orders.Infrastructure.OrdersV2;

public sealed class OrderV2WarehousemanContactEntity
{
    public Guid AccountId { get; set; }
    public Guid TenantAccountId { get; set; }
    public string FirstName { get; set; } = string.Empty;
    public string LastName { get; set; } = string.Empty;
    public string Phone { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public bool IsActive { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
    public DateTimeOffset? UpdatedAt { get; set; }
}
