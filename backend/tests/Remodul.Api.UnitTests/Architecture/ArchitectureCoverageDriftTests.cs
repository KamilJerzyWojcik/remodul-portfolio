// Source-of-truth plan reference:
// tasks/plan_dodania_testow_architektonicznych_archunitnet_2026-03-01.md
namespace Remodul.Api.UnitTests.Architecture;

public sealed class ArchitectureCoverageDriftTests
{
    [Fact]
    public void Every_business_module_in_repo_is_present_in_architecture_manifest()
    {
        var repoProjects = ArchitectureTestCommon.EnumerateRepoProjectNames();
        var businessPrefixes = repoProjects
            .Where(x => x.StartsWith("Remodul.", StringComparison.Ordinal))
            .Where(x => x is not "Remodul.Api" and not "Remodul.SharedKernel")
            .Select(x => x.Split('.')[1])
            .Distinct(StringComparer.Ordinal)
            .OrderBy(x => x, StringComparer.Ordinal)
            .ToList();

        var manifestModules = ArchitectureTestCommon.BusinessModules.Keys
            .OrderBy(x => x, StringComparer.Ordinal)
            .ToList();

        var missing = businessPrefixes.Except(manifestModules, StringComparer.Ordinal).ToList();

        Assert.True(
            missing.Count == 0,
            $"Architecture manifest is missing modules discovered in backend/src. Plan: {ArchitectureTestCommon.PlanReference}" +
            $"{Environment.NewLine}{string.Join(Environment.NewLine, missing)}");
    }

    [Fact]
    public void Manifest_projects_exist_in_backend_source_tree()
    {
        var repoProjects = ArchitectureTestCommon.EnumerateRepoProjectNames().ToHashSet(StringComparer.Ordinal);
        var manifestProjects = ArchitectureTestCommon.BusinessModules.Values
            .SelectMany(x => new[] { x.DomainProject, x.ApplicationProject, x.InfrastructureProject, x.ApiProject })
            .Append(ArchitectureTestCommon.HostProject)
            .Append(ArchitectureTestCommon.SharedKernelProject)
            .Distinct(StringComparer.Ordinal)
            .OrderBy(x => x, StringComparer.Ordinal)
            .ToList();

        var missing = manifestProjects.Where(x => !repoProjects.Contains(x)).ToList();
        Assert.True(
            missing.Count == 0,
            $"Manifest contains projects that do not exist in backend/src. Plan: {ArchitectureTestCommon.PlanReference}" +
            $"{Environment.NewLine}{string.Join(Environment.NewLine, missing)}");
    }

    [Fact]
    public void Architecture_test_suite_contains_expected_rule_files()
    {
        var root = ArchitectureTestCommon.FindRepositoryRoot();
        var architectureDir = Path.Combine(root, "backend", "tests", "Remodul.Api.UnitTests", "Architecture");
        var files = Directory.EnumerateFiles(architectureDir, "*.cs", SearchOption.TopDirectoryOnly)
            .Select(Path.GetFileName)
            .Where(x => x is not null)
            .ToHashSet(StringComparer.Ordinal);

        var expected = new[]
        {
            "GlobalArchitectureTests.cs",
            "IamArchitectureTests.cs",
            "CollaborationArchitectureTests.cs",
            "DirectoriesArchitectureTests.cs",
            "OrdersArchitectureTests.cs",
            "NotificationsArchitectureTests.cs",
            "HostArchitectureTests.cs",
            "SharedKernelArchitectureTests.cs",
            "AssemblyPurityArchitectureTests.cs",
            "NamespaceConsistencyArchitectureTests.cs",
            "CrossModuleContractArchitectureTests.cs",
            "CrossModuleOwnerContractRegistrationArchitectureTests.cs",
            "SqlOwnershipArchitectureTests.cs",
            "MigrationsOwnershipArchitectureTests.cs",
            "ArchitectureCoverageDriftTests.cs",
        };

        var missing = expected.Where(x => !files.Contains(x)).ToList();
        Assert.True(
            missing.Count == 0,
            $"Architecture test coverage drift: expected rule files missing. Plan: {ArchitectureTestCommon.PlanReference}" +
            $"{Environment.NewLine}{string.Join(Environment.NewLine, missing)}");
    }
}
