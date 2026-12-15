// Source-of-truth plan reference:
// tasks/plan_dodania_testow_architektonicznych_archunitnet_2026-03-01.md
using System.Reflection;
using ArchUnitNET.Fluent;
using ArchUnitNET.xUnit;
using static ArchUnitNET.Fluent.ArchRuleDefinition;

namespace Remodul.Api.UnitTests.Architecture;

public sealed class GlobalArchitectureTests
{
    [Fact]
    public void ArchUnit_loader_builds_architecture_model()
    {
        Assert.NotNull(ArchLoader.Instance);
        Assert.NotEmpty(ArchLoader.Instance.Assemblies);
    }

    [Fact]
    public void Domain_assemblies_do_not_depend_on_application_infrastructure_or_api()
    {
        var domainAssemblies = ArchitectureTestCommon.BusinessModules.Values
            .Select(x => ArchitectureTestCommon.ProjectAssemblyByName[x.DomainProject])
            .ToArray();

        AssertAssembliesDoNotReferenceSuffixes(domainAssemblies, ".Application", ".Infrastructure", ".Api");
    }

    [Fact]
    public void ArchUnit_Domain_layer_rules_are_enforced()
    {
        AssertDomainIsolationWithArchUnit("Remodul.Iam");
        AssertDomainIsolationWithArchUnit("Remodul.Collaboration");
        AssertDomainIsolationWithArchUnit("Remodul.Directories");
        AssertDomainIsolationWithArchUnit("Remodul.Notifications");
        AssertDomainIsolationWithArchUnit("Remodul.Orders");
    }

    [Fact]
    public void Application_assemblies_do_not_depend_on_infrastructure_or_api()
    {
        var applicationAssemblies = ArchitectureTestCommon.BusinessModules.Values
            .Select(x => ArchitectureTestCommon.ProjectAssemblyByName[x.ApplicationProject])
            .ToArray();

        AssertAssembliesDoNotReferenceSuffixes(applicationAssemblies, ".Infrastructure", ".Api");
    }

    [Fact]
    public void ArchUnit_Application_layer_rules_are_enforced()
    {
        AssertApplicationIsolationWithArchUnit("Remodul.Iam");
        AssertApplicationIsolationWithArchUnit("Remodul.Collaboration");
        AssertApplicationIsolationWithArchUnit("Remodul.Directories");
        AssertApplicationIsolationWithArchUnit("Remodul.Notifications");
        AssertApplicationIsolationWithArchUnit("Remodul.Orders");
    }

    [Fact]
    public void Infrastructure_assemblies_do_not_reference_foreign_infrastructure()
    {
        var sourceAssemblies = new[]
        {
            typeof(Remodul.Iam.Infrastructure.EfAccountRepository).Assembly,
            typeof(Remodul.Collaboration.Infrastructure.EfPartnershipRepository).Assembly,
            typeof(Remodul.Directories.Infrastructure.EfForemanRepository).Assembly,
            typeof(Remodul.Notifications.Infrastructure.WebPushSubscriptionEntity).Assembly,
            typeof(Remodul.Orders.Infrastructure.Persistence.EfOrderCommandStore).Assembly,
        };

        var violations = new List<string>();
        foreach (var assembly in sourceAssemblies)
        {
            var self = assembly.GetName().Name!;
            var refs = assembly.GetReferencedAssemblies()
                .Select(x => x.Name)
                .Where(x => !string.IsNullOrWhiteSpace(x))
                .Where(x => x!.StartsWith("Remodul.", StringComparison.Ordinal))
                .Where(x => x!.EndsWith(".Infrastructure", StringComparison.Ordinal))
                .Where(x => !string.Equals(x, self, StringComparison.Ordinal))
                .ToList();

            foreach (var reference in refs)
                violations.Add($"{self} -> {reference}");
        }

        Assert.True(
            violations.Count == 0,
            $"Found forbidden infrastructure coupling. Plan: {ArchitectureTestCommon.PlanReference}" +
            $"{Environment.NewLine}{string.Join(Environment.NewLine, violations)}");
    }

    [Fact]
    public void SharedKernel_does_not_depend_on_any_business_module()
    {
        var references = ArchitectureTestCommon.GetRemodulAssemblyReferences(typeof(Remodul.SharedKernel.Class1).Assembly);
        var violations = references
            .Where(x => x.StartsWith("Remodul.Iam.", StringComparison.Ordinal)
                        || x.StartsWith("Remodul.Collaboration.", StringComparison.Ordinal)
                        || x.StartsWith("Remodul.Directories.", StringComparison.Ordinal)
                        || x.StartsWith("Remodul.Notifications.", StringComparison.Ordinal)
                        || x.StartsWith("Remodul.Orders.", StringComparison.Ordinal))
            .ToList();

        Assert.True(
            violations.Count == 0,
            $"SharedKernel must stay independent. Plan: {ArchitectureTestCommon.PlanReference}" +
            $"{Environment.NewLine}{string.Join(Environment.NewLine, violations)}");
    }

    [Fact]
    public void Module_api_assemblies_do_not_reference_any_infrastructure_assembly()
    {
        var apiAssemblies = new[]
        {
            typeof(Remodul.Iam.Api.AuthController).Assembly,
            typeof(Remodul.Collaboration.Api.ContractsController).Assembly,
            typeof(Remodul.Directories.Api.ContractorForemenController).Assembly,
            typeof(Remodul.Notifications.Api.NotificationsWebPushController).Assembly,
            typeof(Remodul.Orders.Api.OrdersApiRegistration).Assembly,
        };

        foreach (var assembly in apiAssemblies)
        {
            var infraRefs = assembly.GetReferencedAssemblies()
                .Select(x => x.Name)
                .Where(x => !string.IsNullOrWhiteSpace(x))
                .Where(x => x!.EndsWith(".Infrastructure", StringComparison.Ordinal))
                .ToList();

            Assert.True(
                infraRefs.Count == 0,
                $"API assembly {assembly.GetName().Name} must not reference infrastructure assemblies. " +
                $"Plan: {ArchitectureTestCommon.PlanReference}{Environment.NewLine}{string.Join(Environment.NewLine, infraRefs)}");
        }
    }

    private static void AssertAssembliesDoNotReferenceSuffixes(
        IEnumerable<Assembly> assemblies,
        params string[] forbiddenSuffixes)
    {
        var violations = new List<string>();

        foreach (var assembly in assemblies)
        {
            var refs = ArchitectureTestCommon.GetRemodulAssemblyReferences(assembly);
            foreach (var reference in refs)
            {
                if (forbiddenSuffixes.Any(suffix => reference.EndsWith(suffix, StringComparison.Ordinal)))
                    violations.Add($"{assembly.GetName().Name} -> {reference}");
            }
        }

        Assert.True(
            violations.Count == 0,
            $"Found forbidden layer dependency. Plan: {ArchitectureTestCommon.PlanReference}" +
            $"{Environment.NewLine}{string.Join(Environment.NewLine, violations)}");
    }

    private static void AssertDomainIsolationWithArchUnit(string modulePrefix)
    {
        var forbiddenLayers = Types().That().ResideInNamespace($"{modulePrefix}.Application", true)
            .Or().ResideInNamespace($"{modulePrefix}.Infrastructure", true)
            .Or().ResideInNamespace($"{modulePrefix}.Api", true);

        IArchRule rule = Types()
            .That().ResideInNamespace($"{modulePrefix}.Domain", true)
            .Should().NotDependOnAny(forbiddenLayers)
            .Because($"domain must stay isolated ({ArchitectureTestCommon.PlanReference})");

        rule.Check(ArchLoader.Instance);
    }

    private static void AssertApplicationIsolationWithArchUnit(string modulePrefix)
    {
        var forbiddenLayers = Types().That().ResideInNamespace($"{modulePrefix}.Infrastructure", true)
            .Or().ResideInNamespace($"{modulePrefix}.Api", true);

        IArchRule rule = Types()
            .That().ResideInNamespace($"{modulePrefix}.Application", true)
            .Should().NotDependOnAny(forbiddenLayers)
            .Because($"application must not depend on infra/api ({ArchitectureTestCommon.PlanReference})");

        rule.Check(ArchLoader.Instance);
    }
}

