using Remodul.Iam.Application.Ports;

namespace Remodul.Orders.Infrastructure.Persistence;

internal static class OrdersRoleMappingRules
{
    internal static string? GetDefaultOrdersV2Role(IamAccountKind accountKind, string? tenantRole)
    {
        if (accountKind is not IamAccountKind.TenantOwner)
            return null;

        return tenantRole switch
        {
            "Client" => "Klient",
            "Contractor" => "Wykonawca",
            _ => null,
        };
    }
}
