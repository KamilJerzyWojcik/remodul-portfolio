using System.Reflection;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Routing;
using Remodul.Api.Infrastructure.Persistence;

namespace Remodul.Api.UnitTests;

public sealed class NonOrdersControllersArchitectureTests
{
    [Fact]
    public void Api_host_does_not_contain_iam_controllers_after_migration()
    {
        var apiAssembly = typeof(Program).Assembly;
        var hostForbiddenTypeNames = new[]
        {
            "AuthController",
            "AdminController",
        };

        foreach (var typeName in hostForbiddenTypeNames)
        {
            var found = apiAssembly.GetTypes().Any(t => string.Equals(t.Name, typeName, StringComparison.Ordinal));
            Assert.False(found, $"Host should not contain '{typeName}' after IAM API migration.");
        }
    }

    [Fact]
    public void Api_host_does_not_contain_collaboration_controllers_after_migration()
    {
        var apiAssembly = typeof(Program).Assembly;
        var hostForbiddenTypeNames = new[]
        {
            "AdminPartnershipsController",
            "ContractsController",
            "DashboardController",
        };

        foreach (var typeName in hostForbiddenTypeNames)
        {
            var found = apiAssembly.GetTypes().Any(t => string.Equals(t.Name, typeName, StringComparison.Ordinal));
            Assert.False(found, $"Host should not contain '{typeName}' after Collaboration API migration.");
        }
    }

    [Fact]
    public void Api_host_does_not_contain_directories_controllers_after_migration()
    {
        var apiAssembly = typeof(Program).Assembly;
        var hostForbiddenTypeNames = new[]
        {
            "ClientController",
            "ContractorController",
        };

        foreach (var typeName in hostForbiddenTypeNames)
        {
            var found = apiAssembly.GetTypes().Any(t => string.Equals(t.Name, typeName, StringComparison.Ordinal));
            Assert.False(found, $"Host should not contain '{typeName}' after Directories API migration.");
        }
    }

    [Fact]
    public void Non_orders_controllers_do_not_inject_DbContext_into_actions()
    {
        var controllerTypes = new[]
        {
            typeof(TestApiController),
        };

        foreach (var controllerType in controllerTypes)
        {
            var actionMethods = controllerType
                .GetMethods(BindingFlags.Instance | BindingFlags.Public | BindingFlags.DeclaredOnly)
                .Where(m => m.GetCustomAttributes().Any(a => a is HttpMethodAttribute))
                .ToList();

            Assert.NotEmpty(actionMethods);

            foreach (var action in actionMethods)
            {
                Assert.DoesNotContain(
                    action.GetParameters(),
                    parameter => parameter.ParameterType == typeof(RemodulDbContext));
            }
        }
    }

    [Fact]
    public void Non_orders_legacy_runtime_types_are_removed_from_api_layer()
    {
        var apiAssembly = typeof(Program).Assembly;
        var legacyTypeNames = new[]
        {
            "EfAccountRepository",
            "AspNetPasswordHasher",
            "SecurePasswordGenerator",
            "EfPartnershipRepository",
            "EfContractRepository",
            "EfContractHistoryRepository",
            "EfDashboardEventRepository",
            "EfCapacityQuery",
            "EfBuildingRepository",
            "EfForemanRepository",
            "EfForemanBookingRepository",
        };

        foreach (var legacyTypeName in legacyTypeNames)
        {
            var found = apiAssembly.GetTypes().Any(t => string.Equals(t.Name, legacyTypeName, StringComparison.Ordinal));
            Assert.False(found, $"Legacy type '{legacyTypeName}' should not exist in Remodul.Api assembly.");
        }
    }
}
