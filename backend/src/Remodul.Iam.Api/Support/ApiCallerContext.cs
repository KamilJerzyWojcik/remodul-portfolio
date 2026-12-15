using System.Security.Claims;

namespace Remodul.Iam.Api.Support;

internal static class ApiCallerContext
{
    public static Guid GetAccountId(ClaimsPrincipal user)
    {
        var sub = user.FindFirstValue(ClaimTypes.NameIdentifier) ?? user.FindFirstValue("sub");
        return Guid.Parse(sub ?? throw new InvalidOperationException("Missing subject claim."));
    }

    public static bool IsTenantOwner(ClaimsPrincipal user)
        => string.Equals(user.FindFirstValue("accountKind"), "TenantOwner", StringComparison.Ordinal);
}
