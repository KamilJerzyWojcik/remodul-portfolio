// Source-of-truth plan reference:
// tasks/plan_dodania_testow_architektonicznych_archunitnet_2026-03-01.md
using System.Reflection;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Routing;
using Remodul.Api.Infrastructure.Persistence;

namespace Remodul.Api.UnitTests.Architecture;

public sealed class OrdersArchitectureTests
{
    [Fact]
    public void Orders_Domain_Is_Isolated()
    {
        ArchitectureTestCommon.AssertNoForbiddenReferences(
            typeof(Remodul.Orders.Domain.Calendar.OrdersCalendarRules).Assembly,
            "Remodul.Orders.Application",
            "Remodul.Orders.Infrastructure",
            "Remodul.Orders.Api");
    }

    [Fact]
    public void Orders_Application_DoesNotDependOn_Infrastructure_Or_Api()
    {
        ArchitectureTestCommon.AssertNoForbiddenReferences(
            typeof(Remodul.Orders.Application.UseCases.OrdersCore.CreateOrderCommand).Assembly,
            "Remodul.Orders.Infrastructure",
            "Remodul.Orders.Api");
    }

    [Fact]
    public void Orders_Infrastructure_DoesNotDependOn_Foreign_Infrastructure()
    {
        var refs = ArchitectureTestCommon.GetRemodulAssemblyReferences(typeof(Remodul.Orders.Infrastructure.Persistence.EfOrderCommandStore).Assembly);
        var violations = refs
            .Where(x => x.EndsWith(".Infrastructure", StringComparison.Ordinal))
            .Where(x => !string.Equals(x, "Remodul.Orders.Infrastructure", StringComparison.Ordinal))
            .ToList();

        Assert.True(
            violations.Count == 0,
            $"Orders Infrastructure has forbidden dependencies. Plan: {ArchitectureTestCommon.PlanReference}" +
            $"{Environment.NewLine}{string.Join(Environment.NewLine, violations)}");
    }

    [Fact]
    public void Orders_Api_DoesNotDependOn_DbContext_Or_InfrastructureTypes()
    {
        var controllerTypes = typeof(Remodul.Orders.Api.OrdersApiRegistration).Assembly
            .GetTypes()
            .Where(t => typeof(ControllerBase).IsAssignableFrom(t))
            .Where(t => t.Name.StartsWith("OrdersV2", StringComparison.Ordinal))
            .Where(t => t.Name.EndsWith("Controller", StringComparison.Ordinal))
            .ToList();

        foreach (var controllerType in controllerTypes)
        {
            var actionMethods = controllerType
                .GetMethods(BindingFlags.Instance | BindingFlags.Public | BindingFlags.DeclaredOnly)
                .Where(m => m.GetCustomAttributes().Any(a => a is HttpMethodAttribute))
                .ToList();

            Assert.NotEmpty(actionMethods);
            foreach (var action in actionMethods)
            {
                Assert.DoesNotContain(action.GetParameters(), p => p.ParameterType == typeof(RemodulDbContext));
            }
        }
    }

    [Fact]
    public void Orders_Infrastructure_OnlyAllowedForeignDeps_Are_Owner_Applications()
    {
        var refs = ArchitectureTestCommon.GetRemodulAssemblyReferences(typeof(Remodul.Orders.Infrastructure.Persistence.EfOrderCommandStore).Assembly);
        var foreign = refs
            .Where(x => !x.StartsWith("Remodul.Orders.", StringComparison.Ordinal))
            .Where(x => !string.Equals(x, "Remodul.SharedKernel", StringComparison.Ordinal))
            .ToList();

        var allowed = ArchitectureTestCommon.GetAllowedForeignDeps("Remodul.Orders.Infrastructure");

        var violations = foreign.Where(x => !allowed.Contains(x)).ToList();

        Assert.True(
            violations.Count == 0,
            $"Orders Infrastructure has non-whitelisted foreign deps. Plan: {ArchitectureTestCommon.PlanReference}" +
            $"{Environment.NewLine}{string.Join(Environment.NewLine, violations)}");
    }

    [Fact]
    public void Orders_Infrastructure_DoesNotUse_ForeignOwnerEntityTypes_ForWritePaths()
    {
        var runtimeDir = Path.Combine(
            ArchitectureTestCommon.BackendSrcRoot(),
            "Remodul.Orders.Infrastructure",
            "Persistence",
            "Orders");

        var runtimeFiles = Directory.EnumerateFiles(runtimeDir, "*.cs", SearchOption.TopDirectoryOnly).ToList();
        var content = string.Join(Environment.NewLine, runtimeFiles.Select(File.ReadAllText));
        var forbiddenWrite = content.Contains("INSERT INTO iam_accounts", StringComparison.OrdinalIgnoreCase)
            || content.Contains("UPDATE iam_accounts", StringComparison.OrdinalIgnoreCase)
            || content.Contains("DELETE FROM iam_accounts", StringComparison.OrdinalIgnoreCase);

        Assert.False(
            forbiddenWrite,
            $"Orders write paths cannot modify IAM tables directly. Plan: {ArchitectureTestCommon.PlanReference}");
    }
}

