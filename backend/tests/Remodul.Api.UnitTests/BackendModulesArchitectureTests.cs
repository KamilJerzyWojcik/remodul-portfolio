using System.Xml.Linq;

namespace Remodul.Api.UnitTests;

public sealed class BackendModulesArchitectureTests
{
    [Fact]
    public void Infrastructure_projects_do_not_reference_other_infrastructure_projects()
    {
        var repoRoot = FindRepositoryRoot();
        var srcRoot = Path.Combine(repoRoot, "backend", "src");
        var infrastructureProjects = Directory
            .EnumerateFiles(srcRoot, "*.Infrastructure.csproj", SearchOption.AllDirectories)
            .OrderBy(x => x, StringComparer.OrdinalIgnoreCase)
            .ToList();

        Assert.NotEmpty(infrastructureProjects);

        var violations = new List<string>();

        foreach (var projectPath in infrastructureProjects)
        {
            var projectFileName = Path.GetFileName(projectPath);
            var project = XDocument.Load(projectPath);
            var references = project
                .Descendants("ProjectReference")
                .Select(x => x.Attribute("Include")?.Value)
                .Where(x => !string.IsNullOrWhiteSpace(x))
                .Select(x => Path.GetFileName(x!))
                .Where(x => x is not null && x.EndsWith(".Infrastructure.csproj", StringComparison.OrdinalIgnoreCase))
                .ToList();

            foreach (var reference in references)
                violations.Add($"{projectFileName} -> {reference}");
        }

        Assert.True(
            violations.Count == 0,
            $"Found forbidden infrastructure coupling:{Environment.NewLine}{string.Join(Environment.NewLine, violations)}");
    }

    private static string FindRepositoryRoot()
    {
        var directory = new DirectoryInfo(AppContext.BaseDirectory);
        while (directory is not null)
        {
            var backendSrc = Path.Combine(directory.FullName, "backend", "src");
            if (Directory.Exists(backendSrc))
                return directory.FullName;

            directory = directory.Parent;
        }

        throw new InvalidOperationException("Repository root not found.");
    }
}
