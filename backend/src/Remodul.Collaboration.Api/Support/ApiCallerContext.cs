using System.Security.Claims;
using Remodul.Collaboration.Domain;

namespace Remodul.Collaboration.Api.Support;

internal static class ApiCallerContext
{
    public static Guid GetAccountId(ClaimsPrincipal user)
    {
        var sub = user.FindFirstValue(ClaimTypes.NameIdentifier) ?? user.FindFirstValue("sub");
        return Guid.Parse(sub ?? throw new InvalidOperationException("Missing subject claim."));
    }

    public static PartyRole GetPartyRole(ClaimsPrincipal user)
    {
        var role = user.FindFirstValue(ClaimTypes.Role);
        return role switch
        {
            "Client" => PartyRole.Client,
            "Contractor" => PartyRole.Contractor,
            _ => PartyRole.None,
        };
    }

    public static bool IsTenantOwner(ClaimsPrincipal user)
        => string.Equals(user.FindFirstValue("accountKind"), "TenantOwner", StringComparison.Ordinal);
}
