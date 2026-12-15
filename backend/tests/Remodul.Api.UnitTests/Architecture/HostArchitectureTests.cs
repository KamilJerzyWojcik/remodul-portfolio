// Source-of-truth plan reference:
// tasks/plan_dodania_testow_architektonicznych_archunitnet_2026-03-01.md
using System.Reflection;
using System.Xml.Linq;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Routing;
using Remodul.Api.Infrastructure.Persistence;

namespace Remodul.Api.UnitTests.Architecture;

public sealed class HostArchitectureTests
{
    [Fact]
    public void Host_DoesNotContain_ModuleBusinessControllers()
    {
        var apiAssembly = typeof(Program).Assembly;
        var hostForbiddenTypeNames = new[]
        {
            "AuthController",
            "AdminAccountsController",
            "AdminPartnershipsController",
            "ContractsController",
            "DashboardController",
            "ClientBuildingsController",
            "ContractorForemenController",
            "OrdersV2OrdersController",
            "OrdersV2ActorsController",
            "OrdersV2WorkforceController",
            "OrdersV2DocumentsController",
            "OrdersV2PlanningController",
        };

        foreach (var typeName in hostForbiddenTypeNames)
        {
            var found = apiAssembly.GetTypes().Any(t => string.Equals(t.Name, typeName, StringComparison.Ordinal));
            Assert.False(found, $"Host should not contain '{typeName}'. Plan: {ArchitectureTestCommon.PlanReference}");
        }
    }

    [Fact]
    public void Host_DoesNotContain_ModuleRuntimeRepositories()
    {
        var apiAssembly = typeof(Program).Assembly;
        var forbiddenTypeNames = new[]
        {
            "OrdersRepository",
            "EfAccountRepository",
            "EfPartnershipRepository",
            "EfBuildingRepository",
            "EfForemanRepository",
        };

        foreach (var typeName in forbiddenTypeNames)
        {
            var found = apiAssembly.GetTypes().Any(t => string.Equals(t.Name, typeName, StringComparison.Ordinal));
            Assert.False(found, $"Host should not contain runtime repository '{typeName}'. Plan: {ArchitectureTestCommon.PlanReference}");
        }
    }

    [Fact]
    public void Host_Controllers_DoNotInject_DbContext_InActions()
    {
        var apiAssembly = typeof(Program).Assembly;
        var hostControllers = apiAssembly.GetTypes()
            .Where(t => t.IsClass && !t.IsAbstract && typeof(ControllerBase).IsAssignableFrom(t))
            .ToList();

        Assert.NotEmpty(hostControllers);
        foreach (var controllerType in hostControllers)
        {
            var actionMethods = controllerType
                .GetMethods(BindingFlags.Instance | BindingFlags.Public | BindingFlags.DeclaredOnly)
                .Where(m => m.GetCustomAttributes().Any(a => a is HttpMethodAttribute))
                .ToList();

            foreach (var action in actionMethods)
            {
                Assert.DoesNotContain(action.GetParameters(), p => p.ParameterType == typeof(RemodulDbContext));
            }
        }
    }

    [Fact]
    public void Host_TestSupport_DoesNotOwn_ModulePersistence_Except_DatabaseResetter()
    {
        var root = ArchitectureTestCommon.FindRepositoryRoot();
        var testSupportRoot = Path.Combine(
            ArchitectureTestCommon.BackendSrcRoot(),
            "Remodul.Api",
            "TestSupport");

        var violations = new List<string>();
        foreach (var file in Directory.EnumerateFiles(testSupportRoot, "*.cs", SearchOption.TopDirectoryOnly))
        {
            if (string.Equals(Path.GetFileName(file), "TestDatabaseResetter.cs", StringComparison.Ordinal))
                continue;

            var relative = Path.GetRelativePath(root, file);
            var lines = File.ReadAllLines(file);
            for (var i = 0; i < lines.Length; i++)
            {
                var line = lines[i].Trim();
                if (line.StartsWith("using Remodul.", StringComparison.Ordinal)
                    && line.Contains(".Infrastructure", StringComparison.Ordinal))
                {
                    violations.Add($"{relative}:{i + 1} imports module Infrastructure: {line}");
                    continue;
                }

                if (line.Contains("DbContext", StringComparison.Ordinal)
                    || line.Contains("DbSet<", StringComparison.Ordinal)
                    || line.Contains(".Set<", StringComparison.Ordinal)
                    || line.Contains("ExecuteSql", StringComparison.Ordinal)
                    || line.Contains("IOrderDocumentStorage", StringComparison.Ordinal)
                    || line.Contains("OrdersRealtimeNotificationFactory", StringComparison.Ordinal)
                    || line.Contains("IOrdersRealtimePublisher", StringComparison.Ordinal))
                {
                    violations.Add($"{relative}:{i + 1} owns module persistence/infrastructure detail: {line}");
                }
            }
        }

        Assert.True(
            violations.Count == 0,
            $"Host TestSupport must orchestrate module-owned test seed ports instead of owning persistence details. Plan: {ArchitectureTestCommon.PlanReference}{Environment.NewLine}" +
            $"{string.Join(Environment.NewLine, violations)}");
    }

    [Fact]
    public void TestSupport_SeedAndScenarioClasses_StaySmallEnoughToReview()
    {
        var root = ArchitectureTestCommon.FindRepositoryRoot();
        var backendSrc = ArchitectureTestCommon.BackendSrcRoot();
        var guardedFiles = Directory.EnumerateFiles(backendSrc, "*.cs", SearchOption.AllDirectories)
            .Where(file =>
            {
                var name = Path.GetFileName(file);
                return name.EndsWith("TestSeedPort.cs", StringComparison.Ordinal)
                       || name.EndsWith("TestScenarioSeeder.cs", StringComparison.Ordinal);
            })
            .ToList();

        Assert.NotEmpty(guardedFiles);

        var violations = guardedFiles
            .Select(file => new
            {
                RelativePath = Path.GetRelativePath(root, file),
                LineCount = File.ReadLines(file).Count(),
            })
            .Where(x => x.LineCount > 400)
            .Select(x => $"{x.RelativePath}: {x.LineCount} lines")
            .ToList();

        Assert.True(
            violations.Count == 0,
            $"Test seed/scenario classes must stay below 400 lines. Plan: {ArchitectureTestCommon.PlanReference}{Environment.NewLine}" +
            $"{string.Join(Environment.NewLine, violations)}");
    }

    [Fact]
    public void Host_TestSupport_RequestBuilders_StaySmallEnoughToReview()
    {
        var root = ArchitectureTestCommon.FindRepositoryRoot();
        var testSupportRoot = Path.Combine(
            ArchitectureTestCommon.BackendSrcRoot(),
            "Remodul.Api",
            "TestSupport");

        var violations = Directory.EnumerateFiles(testSupportRoot, "*RequestBuilder.cs", SearchOption.TopDirectoryOnly)
            .Select(file => new
            {
                RelativePath = Path.GetRelativePath(root, file),
                LineCount = File.ReadLines(file).Count(),
            })
            .Where(x => x.LineCount > 250)
            .Select(x => $"{x.RelativePath}: {x.LineCount} lines")
            .ToList();

        Assert.True(
            violations.Count == 0,
            $"Host TestSupport request builders must stay below 250 lines. Plan: {ArchitectureTestCommon.PlanReference}{Environment.NewLine}" +
            $"{string.Join(Environment.NewLine, violations)}");
    }

    [Fact]
    public void Host_CompositionRoot_References_AllowedAssembliesOnly()
    {
        var projectPath = ArchitectureTestCommon.CsprojPath("Remodul.Api");
        var references = ArchitectureTestCommon.GetProjectReferenceAssemblyNames(projectPath);

        var allowed = new HashSet<string>(StringComparer.Ordinal)
        {
            "Remodul.Iam.Api",
            "Remodul.Collaboration.Api",
            "Remodul.Directories.Api",
            "Remodul.Notifications.Api",
            "Remodul.Orders.Api",
            "Remodul.Iam.Application",
            "Remodul.Iam.Infrastructure",
            "Remodul.Collaboration.Application",
            "Remodul.Collaboration.Infrastructure",
            "Remodul.Directories.Application",
            "Remodul.Directories.Infrastructure",
            "Remodul.Notifications.Application",
            "Remodul.Notifications.Infrastructure",
            "Remodul.Orders.Application",
            "Remodul.Orders.Infrastructure",
        };

        var violations = references.Where(x => !allowed.Contains(x)).ToList();

        Assert.True(
            violations.Count == 0,
            $"Host composition root has non-whitelisted project references. Plan: {ArchitectureTestCommon.PlanReference}" +
            $"{Environment.NewLine}{string.Join(Environment.NewLine, violations)}");
    }
}
