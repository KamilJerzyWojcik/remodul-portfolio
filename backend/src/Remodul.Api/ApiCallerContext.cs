using System.Security.Claims;
using Remodul.Collaboration.Domain;

internal static class ApiCallerContext
{
    public static Guid GetAccountId(ClaimsPrincipal user)
    {
        var sub = user.FindFirstValue(ClaimTypes.NameIdentifier);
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
}
