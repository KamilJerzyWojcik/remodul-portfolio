namespace Remodul.Orders.Infrastructure.OrdersV2;

public sealed class OrderV2ActorProfileEntity
{
    public Guid AccountId { get; set; }
    public string OrdersRole { get; set; } = string.Empty;
    public Guid TenantAccountId { get; set; }
    public string? FirstName { get; set; }
    public string? LastName { get; set; }
    public string? Phone { get; set; }
    public string? Email { get; set; }
    public bool IsActive { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
}
