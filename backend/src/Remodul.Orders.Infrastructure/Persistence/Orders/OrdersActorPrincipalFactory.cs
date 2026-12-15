using System.Security.Claims;
using Remodul.Orders.Application.UseCases.Common;

namespace Remodul.Orders.Infrastructure.Persistence;

internal static class OrdersActorPrincipalFactory
{
    public static ClaimsPrincipal ToPrincipal(OrdersActorContext actor)
    {
        var accountId = actor.AccountId.ToString();
        var identity = new ClaimsIdentity(
        [
            new Claim(ClaimTypes.NameIdentifier, accountId),
            new Claim("sub", accountId),
        ],
        authenticationType: "OrdersActorContext");

        return new ClaimsPrincipal(identity);
    }
}
