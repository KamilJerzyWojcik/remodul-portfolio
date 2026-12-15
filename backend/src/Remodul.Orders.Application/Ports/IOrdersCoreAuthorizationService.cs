using Remodul.Orders.Application.UseCases.Common;

namespace Remodul.Orders.Application.Ports;

public interface IOrdersCoreAuthorizationService
{
    Task<OrdersActorContext?> ResolveActor(Guid accountId, CancellationToken ct);
}
