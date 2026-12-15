namespace Remodul.Orders.Infrastructure.OrdersV2;

public sealed class OrderV2SubcontractorEntity
{
    public Guid Id { get; set; }
    public Guid ContractorAccountId { get; set; }
    public Guid? AccountId { get; set; }
    public string FirstName { get; set; } = string.Empty;
    public string LastName { get; set; } = string.Empty;
    public string Phone { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string PasswordHash { get; set; } = string.Empty;
    public bool IsActive { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
}
