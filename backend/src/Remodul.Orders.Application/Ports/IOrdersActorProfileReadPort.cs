namespace Remodul.Orders.Application.Ports;

public sealed record OrdersActorProfileReadModel(Guid AccountId, string OrdersRole, Guid TenantAccountId, string? DisplayName);

public interface IOrdersActorProfileReadPort
{
    Task<OrdersActorProfileReadModel?> GetActiveByAccountId(Guid accountId, CancellationToken cancellationToken);
}
