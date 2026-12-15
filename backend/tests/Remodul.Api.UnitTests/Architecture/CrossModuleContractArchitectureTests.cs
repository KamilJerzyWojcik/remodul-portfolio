// Source-of-truth plan reference:
// tasks/plan_dodania_testow_architektonicznych_archunitnet_2026-03-01.md
namespace Remodul.Api.UnitTests.Architecture;

public sealed class CrossModuleContractArchitectureTests
{
    [Fact]
    public void Application_projects_do_not_reference_foreign_domain_or_infrastructure_projects()
    {
        var violations = new List<string>();

        foreach (var module in ArchitectureTestCommon.BusinessModules.Values)
        {
            var refs = ArchitectureTestCommon.GetRemodulAssemblyReferences(
                ArchitectureTestCommon.ProjectAssemblyByName[module.ApplicationProject]);

            foreach (var foreign in refs.Where(x => !x.StartsWith(module.ApplicationProject.Replace(".Application", ".", StringComparison.Ordinal), StringComparison.Ordinal)))
            {
                if (foreign.EndsWith(".Domain", StringComparison.Ordinal) || foreign.EndsWith(".Infrastructure", StringComparison.Ordinal))
                    violations.Add($"{module.ApplicationProject} -> {foreign}");
            }
        }

        Assert.True(
            violations.Count == 0,
            $"Application cross-module dependencies must go through owner contracts. Plan: {ArchitectureTestCommon.PlanReference}" +
            $"{Environment.NewLine}{string.Join(Environment.NewLine, violations)}");
    }

    [Fact]
    public void Infrastructure_projects_only_use_foreign_dependencies_from_manifest_whitelist()
    {
        var violations = new List<string>();

        foreach (var module in ArchitectureTestCommon.BusinessModules.Values)
        {
            var project = module.InfrastructureProject;
            var refs = ArchitectureTestCommon.GetRemodulAssemblyReferences(ArchitectureTestCommon.ProjectAssemblyByName[project]);
            var allowed = ArchitectureTestCommon.GetAllowedForeignDeps(project);
            var ownPrefix = project.Replace(".Infrastructure", ".", StringComparison.Ordinal);

            var foreign = refs
                .Where(x => x.StartsWith("Remodul.", StringComparison.Ordinal))
                .Where(x => !x.StartsWith(ownPrefix, StringComparison.Ordinal))
                .Where(x => !string.Equals(x, ArchitectureTestCommon.SharedKernelProject, StringComparison.Ordinal))
                .ToList();

            foreach (var dep in foreign.Where(dep => !allowed.Contains(dep)))
                violations.Add($"{project} -> {dep}");
        }

        Assert.True(
            violations.Count == 0,
            $"Infrastructure foreign dependencies are outside whitelist. Plan: {ArchitectureTestCommon.PlanReference}" +
            $"{Environment.NewLine}{string.Join(Environment.NewLine, violations)}");
    }

    [Fact]
    public void Infrastructure_projects_do_not_reference_foreign_domain_projects()
    {
        var violations = new List<string>();

        foreach (var module in ArchitectureTestCommon.BusinessModules.Values)
        {
            var project = module.InfrastructureProject;
            var refs = ArchitectureTestCommon.GetRemodulAssemblyReferences(ArchitectureTestCommon.ProjectAssemblyByName[project]);
            var ownPrefix = project.Replace(".Infrastructure", ".", StringComparison.Ordinal);

            var foreignDomainRefs = refs
                .Where(x => x.EndsWith(".Domain", StringComparison.Ordinal))
                .Where(x => !x.StartsWith(ownPrefix, StringComparison.Ordinal))
                .ToList();

            foreach (var dep in foreignDomainRefs)
                violations.Add($"{project} -> {dep}");
        }

        Assert.True(
            violations.Count == 0,
            $"Infrastructure must not reference foreign domain assemblies. Plan: {ArchitectureTestCommon.PlanReference}" +
            $"{Environment.NewLine}{string.Join(Environment.NewLine, violations)}");
    }

    [Fact]
    public void Application_and_infrastructure_source_files_do_not_import_foreign_infrastructure_namespaces()
    {
        var srcRoot = ArchitectureTestCommon.BackendSrcRoot();
        var appAndInfraDirs = Directory.EnumerateDirectories(srcRoot, "Remodul.*", SearchOption.TopDirectoryOnly)
            .Where(path => path.EndsWith(".Application", StringComparison.Ordinal) || path.EndsWith(".Infrastructure", StringComparison.Ordinal))
            .ToList();

        var violations = new List<string>();
        foreach (var dir in appAndInfraDirs)
        {
            var projectName = Path.GetFileName(dir);
            var ownPrefix = projectName.Replace(".Application", ".", StringComparison.Ordinal)
                .Replace(".Infrastructure", ".", StringComparison.Ordinal);

            foreach (var file in Directory.EnumerateFiles(dir, "*.cs", SearchOption.AllDirectories))
            {
                var lines = File.ReadAllLines(file);
                for (var i = 0; i < lines.Length; i++)
                {
                    var line = lines[i].Trim();
                    if (!line.StartsWith("using Remodul.", StringComparison.Ordinal))
                        continue;
                    if (!line.Contains(".Infrastructure", StringComparison.Ordinal))
                        continue;
                    if (line.StartsWith("using Remodul.Api.Infrastructure.", StringComparison.Ordinal))
                        continue;
                    if (line.Contains(ownPrefix, StringComparison.Ordinal))
                        continue;

                    violations.Add($"{Path.GetRelativePath(ArchitectureTestCommon.FindRepositoryRoot(), file)}:{i + 1} {line}");
                }
            }
        }

        Assert.True(
            violations.Count == 0,
            $"Source imports foreign Infrastructure namespaces directly. Plan: {ArchitectureTestCommon.PlanReference}" +
            $"{Environment.NewLine}{string.Join(Environment.NewLine, violations)}");
    }
}
