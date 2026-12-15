using Remodul.Iam.Domain;

namespace Remodul.Iam.Api;

internal static class ApiRoleMappingRules
{
    internal static bool IsKnownOrdersV2Role(string? role)
    {
        if (string.IsNullOrWhiteSpace(role))
            return false;

        return role.Trim() switch
        {
            "Klient" => true,
            "Specjalista" => true,
            "Partner" => true,
            "Magazynier" => true,
            "Wykonawca" => true,
            "Koordynator" => true,
            "Podwykonawca" => true,
            "Pracownik" => true,
            _ => false,
        };
    }

    internal static string? GetDefaultOrdersV2Role(AccountKind accountKind, string? tenantRole)
    {
        if (accountKind is not AccountKind.TenantOwner)
            return null;

        return tenantRole switch
        {
            "Client" => "Klient",
            "Contractor" => "Wykonawca",
            _ => null,
        };
    }
}
