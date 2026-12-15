using Remodul.Iam.Api;
using Remodul.Iam.Domain;

namespace Remodul.Api.UnitTests;

public sealed class ApiRoleMappingRulesTests
{
    [Theory]
    [InlineData("Klient")]
    [InlineData("Specjalista")]
    [InlineData("Partner")]
    [InlineData("Wykonawca")]
    [InlineData("Koordynator")]
    [InlineData("Podwykonawca")]
    [InlineData("Pracownik")]
    [InlineData("Magazynier")]
    [InlineData(" Klient ")]
    public void Known_orders_roles_are_accepted(string role)
    {
        var known = ApiRoleMappingRules.IsKnownOrdersV2Role(role);

        Assert.True(known);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData(" ")]
    [InlineData("Admin")]
    [InlineData("unknown")]
    public void Unknown_orders_roles_are_rejected(string? role)
    {
        var known = ApiRoleMappingRules.IsKnownOrdersV2Role(role);

        Assert.False(known);
    }

    [Theory]
    [InlineData(AccountKind.TenantOwner, "Client", "Klient")]
    [InlineData(AccountKind.TenantOwner, "Contractor", "Wykonawca")]
    [InlineData(AccountKind.TenantOwner, "Admin", null)]
    [InlineData(AccountKind.TenantOwner, null, null)]
    [InlineData(AccountKind.OrdersActor, "Contractor", null)]
    public void Tenant_role_to_orders_role_mapping_is_preserved(AccountKind accountKind, string? tenantRole, string? expected)
    {
        var mapped = ApiRoleMappingRules.GetDefaultOrdersV2Role(accountKind, tenantRole);

        Assert.Equal(expected, mapped);
    }
}
