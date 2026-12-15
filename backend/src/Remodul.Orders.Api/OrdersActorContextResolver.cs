using System.Security.Claims;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;

namespace Remodul.Orders.Api;

public sealed class OrdersActorContextResolver(IOrdersCoreAuthorizationService authorizationService)
{
    public async Task<OrdersActorContext?> Resolve(ClaimsPrincipal user, CancellationToken ct)
    {
        var accountIdClaim = user.FindFirstValue("sub") ?? user.FindFirstValue(ClaimTypes.NameIdentifier);
        if (!Guid.TryParse(accountIdClaim, out var accountId))
            return null;

        return await authorizationService.ResolveActor(accountId, ct);
    }
}
