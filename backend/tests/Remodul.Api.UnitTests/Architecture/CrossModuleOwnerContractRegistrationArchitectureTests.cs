// Source-of-truth plan reference:
// tasks/plan_dodania_testow_architektonicznych_archunitnet_2026-03-01.md
namespace Remodul.Api.UnitTests.Architecture;

public sealed class CrossModuleOwnerContractRegistrationArchitectureTests
{
    [Fact]
    public void Iam_module_registers_owner_account_contracts()
    {
        var path = Path.Combine(
            ArchitectureTestCommon.BackendSrcRoot(),
            "Remodul.Iam.Infrastructure",
            "IamModuleRegistration.cs");

        var content = File.ReadAllText(path);

        Assert.Contains("IOrdersAccountProvisioningPort", content, StringComparison.Ordinal);
        Assert.Contains("IIamAccountReadPort", content, StringComparison.Ordinal);
    }

    [Fact]
    public void Directories_module_registers_owner_capacity_contract()
    {
        var path = Path.Combine(
            ArchitectureTestCommon.BackendSrcRoot(),
            "Remodul.Directories.Infrastructure",
            "DirectoriesModuleRegistration.cs");

        var content = File.ReadAllText(path);

        Assert.Contains("IDirectoriesCapacityReadPort", content, StringComparison.Ordinal);
    }

    [Fact]
    public void Orders_module_registers_owner_actor_profile_read_contract()
    {
        var path = Path.Combine(
            ArchitectureTestCommon.BackendSrcRoot(),
            "Remodul.Orders.Infrastructure",
            "Persistence",
            "Orders",
            "OrdersModuleRegistration.cs");

        var content = File.ReadAllText(path);

        Assert.Contains("IOrdersActorProfileReadPort", content, StringComparison.Ordinal);
    }
}
