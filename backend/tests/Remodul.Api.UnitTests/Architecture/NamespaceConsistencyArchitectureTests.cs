// Source-of-truth plan reference:
// tasks/plan_dodania_testow_architektonicznych_archunitnet_2026-03-01.md
namespace Remodul.Api.UnitTests.Architecture;

public sealed class NamespaceConsistencyArchitectureTests
{
    [Fact]
    public void Domain_Application_Infrastructure_types_follow_namespace_to_assembly_convention()
    {
        var projectNames = ArchitectureTestCommon.BusinessModules.Values
            .SelectMany(x => new[] { x.DomainProject, x.ApplicationProject, x.InfrastructureProject })
            .Distinct(StringComparer.Ordinal)
            .ToList();

        var violations = new List<string>();
        foreach (var projectName in projectNames)
        {
            var assembly = ArchitectureTestCommon.ProjectAssemblyByName[projectName];
            var types = assembly.GetTypes()
                .Where(t => !t.IsCompilerGenerated())
                .Where(t => !string.IsNullOrWhiteSpace(t.Namespace))
                .ToList();

            foreach (var type in types)
            {
                if (!type.Namespace!.StartsWith(projectName, StringComparison.Ordinal))
                    violations.Add($"{assembly.GetName().Name}: {type.FullName}");
            }
        }

        Assert.True(
            violations.Count == 0,
            $"Namespace drift detected (namespace should start with project/assembly name). Plan: {ArchitectureTestCommon.PlanReference}" +
            $"{Environment.NewLine}{string.Join(Environment.NewLine, violations)}");
    }
}

internal static class NamespaceConsistencyTypeExtensions
{
    internal static bool IsCompilerGenerated(this Type type)
        => type.FullName?.Contains("<", StringComparison.Ordinal) == true;
}

