namespace Remodul.Orders.Infrastructure.OrdersV2;

public sealed class OrderV2WorkerEntity
{
    public Guid Id { get; set; }
    public Guid ContractorAccountId { get; set; }
    public Guid? SubcontractorId { get; set; }
    public string FirstName { get; set; } = string.Empty;
    public string LastName { get; set; } = string.Empty;
    public string Phone { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string? PasswordHash { get; set; }
    public bool IsActive { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
}
