namespace Remodul.Orders.Application.Ports;

public interface IOrderActorProfileRepository
{
    Task<OrderActorProfile?> GetByAccountId(Guid accountId, CancellationToken ct);
}

public sealed record OrderActorProfile(Guid AccountId, Guid TenantAccountId, string OrdersRole, bool IsActive);
