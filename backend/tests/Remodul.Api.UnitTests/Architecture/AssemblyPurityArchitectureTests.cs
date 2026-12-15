// Source-of-truth plan reference:
// tasks/plan_dodania_testow_architektonicznych_archunitnet_2026-03-01.md
namespace Remodul.Api.UnitTests.Architecture;

public sealed class AssemblyPurityArchitectureTests
{
    [Fact]
    public void Domain_assemblies_are_free_of_framework_infrastructure_dependencies()
    {
        var forbiddenPrefixes = new[]
        {
            "Microsoft.EntityFrameworkCore",
            "Microsoft.AspNetCore",
            "Npgsql",
            "System.Data",
        };

        foreach (var module in ArchitectureTestCommon.BusinessModules.Values)
        {
            var assembly = ArchitectureTestCommon.ProjectAssemblyByName[module.DomainProject];
            AssertAssemblyDoesNotReferencePrefixes(assembly, forbiddenPrefixes);
        }
    }

    [Fact]
    public void Application_assemblies_are_free_of_AspNetCore_and_EFCore_dependencies()
    {
        var forbiddenPrefixes = new[]
        {
            "Microsoft.EntityFrameworkCore",
            "Microsoft.AspNetCore",
        };

        foreach (var module in ArchitectureTestCommon.BusinessModules.Values)
        {
            var assembly = ArchitectureTestCommon.ProjectAssemblyByName[module.ApplicationProject];
            AssertAssemblyDoesNotReferencePrefixes(assembly, forbiddenPrefixes);
        }
    }

    private static void AssertAssemblyDoesNotReferencePrefixes(
        System.Reflection.Assembly assembly,
        IReadOnlyList<string> forbiddenPrefixes)
    {
        var violations = assembly.GetReferencedAssemblies()
            .Select(x => x.Name)
            .Where(x => !string.IsNullOrWhiteSpace(x))
            .Where(x => forbiddenPrefixes.Any(prefix => x!.StartsWith(prefix, StringComparison.Ordinal)))
            .Distinct(StringComparer.Ordinal)
            .OrderBy(x => x, StringComparer.Ordinal)
            .ToList();

        Assert.True(
            violations.Count == 0,
            $"Forbidden dependency found in {assembly.GetName().Name}. Plan: {ArchitectureTestCommon.PlanReference}" +
            $"{Environment.NewLine}{string.Join(Environment.NewLine, violations)}");
    }
}

