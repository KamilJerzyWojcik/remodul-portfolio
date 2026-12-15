// Source-of-truth plan reference:
// tasks/plan_dodania_testow_architektonicznych_archunitnet_2026-03-01.md
using System.Reflection;
using System.Xml.Linq;

namespace Remodul.Api.UnitTests.Architecture;

internal static class ArchitectureTestCommon
{
    internal const string PlanReference =
        "tasks/plan_dodania_testow_architektonicznych_archunitnet_2026-03-01.md";

    internal static string FindRepositoryRoot()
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

    internal static string BackendSrcRoot() => Path.Combine(FindRepositoryRoot(), "backend", "src");

    internal static string CsprojPath(string projectName)
        => Path.Combine(BackendSrcRoot(), projectName, $"{projectName}.csproj");

    internal static IReadOnlyList<string> GetProjectReferenceAssemblyNames(string projectPath)
    {
        var project = XDocument.Load(projectPath);
        return project
            .Descendants("ProjectReference")
            .Select(x => x.Attribute("Include")?.Value)
            .Where(x => !string.IsNullOrWhiteSpace(x))
            .Select(x => Path.GetFileNameWithoutExtension(NormalizeProjectPath(x!)))
            .Where(x => !string.IsNullOrWhiteSpace(x))
            .Distinct(StringComparer.Ordinal)
            .OrderBy(x => x, StringComparer.Ordinal)
            .ToList()!;
    }

    private static string NormalizeProjectPath(string path)
        => path.Replace('\\', Path.DirectorySeparatorChar).Replace('/', Path.DirectorySeparatorChar);

    internal static IReadOnlyList<string> GetRemodulAssemblyReferences(Assembly assembly)
        => assembly.GetReferencedAssemblies()
            .Select(x => x.Name)
            .Where(x => !string.IsNullOrWhiteSpace(x))
            .Where(x => x!.StartsWith("Remodul.", StringComparison.Ordinal))
            .Distinct(StringComparer.Ordinal)
            .OrderBy(x => x, StringComparer.Ordinal)
            .ToList()!;

    internal static readonly IReadOnlyDictionary<string, ModuleManifest> BusinessModules =
        new Dictionary<string, ModuleManifest>(StringComparer.Ordinal)
        {
            ["Iam"] = new(
                ModuleName: "Iam",
                DomainProject: "Remodul.Iam.Domain",
                ApplicationProject: "Remodul.Iam.Application",
                InfrastructureProject: "Remodul.Iam.Infrastructure",
                ApiProject: "Remodul.Iam.Api"),
            ["Collaboration"] = new(
                ModuleName: "Collaboration",
                DomainProject: "Remodul.Collaboration.Domain",
                ApplicationProject: "Remodul.Collaboration.Application",
                InfrastructureProject: "Remodul.Collaboration.Infrastructure",
                ApiProject: "Remodul.Collaboration.Api"),
            ["Directories"] = new(
                ModuleName: "Directories",
                DomainProject: "Remodul.Directories.Domain",
                ApplicationProject: "Remodul.Directories.Application",
                InfrastructureProject: "Remodul.Directories.Infrastructure",
                ApiProject: "Remodul.Directories.Api"),
            ["Notifications"] = new(
                ModuleName: "Notifications",
                DomainProject: "Remodul.Notifications.Domain",
                ApplicationProject: "Remodul.Notifications.Application",
                InfrastructureProject: "Remodul.Notifications.Infrastructure",
                ApiProject: "Remodul.Notifications.Api"),
            ["Orders"] = new(
                ModuleName: "Orders",
                DomainProject: "Remodul.Orders.Domain",
                ApplicationProject: "Remodul.Orders.Application",
                InfrastructureProject: "Remodul.Orders.Infrastructure",
                ApiProject: "Remodul.Orders.Api"),
        };

    internal static readonly string HostProject = "Remodul.Api";
    internal static readonly string SharedKernelProject = "Remodul.SharedKernel";

    internal static readonly IReadOnlyDictionary<string, IReadOnlySet<string>> AllowedForeignDepsByInfrastructureProject =
        new Dictionary<string, IReadOnlySet<string>>(StringComparer.Ordinal)
        {
            ["Remodul.Iam.Infrastructure"] = new HashSet<string>(StringComparer.Ordinal),
            ["Remodul.Collaboration.Infrastructure"] = new HashSet<string>(StringComparer.Ordinal)
            {
                "Remodul.Iam.Application",
                "Remodul.Directories.Application",
            },
            ["Remodul.Directories.Infrastructure"] = new HashSet<string>(StringComparer.Ordinal),
            ["Remodul.Notifications.Infrastructure"] = new HashSet<string>(StringComparer.Ordinal),
            ["Remodul.Orders.Infrastructure"] = new HashSet<string>(StringComparer.Ordinal)
            {
                "Remodul.Iam.Application",
                "Remodul.Collaboration.Application",
                "Remodul.Notifications.Application",
            },
        };

    internal static readonly IReadOnlyDictionary<string, string> TableOwnerByPrefix =
        new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
        {
            ["iam_"] = "Iam",
            ["collaboration_"] = "Collaboration",
            ["directories_"] = "Directories",
            ["notifications_"] = "Notifications",
            ["orders."] = "Orders",
        };

    internal static readonly IReadOnlyDictionary<string, Assembly> ProjectAssemblyByName =
        new Dictionary<string, Assembly>(StringComparer.Ordinal)
        {
            ["Remodul.SharedKernel"] = typeof(Remodul.SharedKernel.Class1).Assembly,
            ["Remodul.Iam.Domain"] = typeof(Remodul.Iam.Domain.Account).Assembly,
            ["Remodul.Iam.Application"] = typeof(Remodul.Iam.Application.Auth.Login).Assembly,
            ["Remodul.Iam.Infrastructure"] = typeof(Remodul.Iam.Infrastructure.EfAccountRepository).Assembly,
            ["Remodul.Iam.Api"] = typeof(Remodul.Iam.Api.AuthController).Assembly,
            ["Remodul.Collaboration.Domain"] = typeof(Remodul.Collaboration.Domain.Partnership).Assembly,
            ["Remodul.Collaboration.Application"] = typeof(Remodul.Collaboration.Application.Admin.CreatePartnership).Assembly,
            ["Remodul.Collaboration.Infrastructure"] = typeof(Remodul.Collaboration.Infrastructure.EfPartnershipRepository).Assembly,
            ["Remodul.Collaboration.Api"] = typeof(Remodul.Collaboration.Api.ContractsController).Assembly,
            ["Remodul.Directories.Domain"] = typeof(Remodul.Directories.Domain.Foreman).Assembly,
            ["Remodul.Directories.Application"] = typeof(Remodul.Directories.Application.Contractor.CreateForeman).Assembly,
            ["Remodul.Directories.Infrastructure"] = typeof(Remodul.Directories.Infrastructure.EfForemanRepository).Assembly,
            ["Remodul.Directories.Api"] = typeof(Remodul.Directories.Api.ContractorForemenController).Assembly,
            ["Remodul.Notifications.Domain"] = typeof(Remodul.Notifications.Domain.WebPushSubscription).Assembly,
            ["Remodul.Notifications.Application"] = typeof(Remodul.Notifications.Application.WebPush.UpsertWebPushSubscription).Assembly,
            ["Remodul.Notifications.Infrastructure"] = typeof(Remodul.Notifications.Infrastructure.WebPushSubscriptionEntity).Assembly,
            ["Remodul.Notifications.Api"] = typeof(Remodul.Notifications.Api.NotificationsWebPushController).Assembly,
            ["Remodul.Orders.Domain"] = typeof(Remodul.Orders.Domain.Calendar.OrdersCalendarRules).Assembly,
            ["Remodul.Orders.Application"] = typeof(Remodul.Orders.Application.UseCases.OrdersCore.CreateOrderCommand).Assembly,
            ["Remodul.Orders.Infrastructure"] = typeof(Remodul.Orders.Infrastructure.Persistence.EfOrderCommandStore).Assembly,
            ["Remodul.Orders.Api"] = typeof(Remodul.Orders.Api.OrdersApiRegistration).Assembly,
            ["Remodul.Api"] = typeof(Program).Assembly,
        };

    internal static void AssertNoForbiddenReferences(
        Assembly assembly,
        params string[] forbiddenAssemblyPrefixes)
    {
        var references = GetRemodulAssemblyReferences(assembly);
        var violations = references
            .Where(reference => forbiddenAssemblyPrefixes.Any(prefix => reference.StartsWith(prefix, StringComparison.Ordinal)))
            .ToList();

        Assert.True(
            violations.Count == 0,
            $"Forbidden assembly references in {assembly.GetName().Name}. " +
            $"Plan: {PlanReference}{Environment.NewLine}{string.Join(Environment.NewLine, violations)}");
    }

    internal static IReadOnlyList<string> EnumerateRepoProjectNames()
        => Directory.EnumerateFiles(BackendSrcRoot(), "*.csproj", SearchOption.AllDirectories)
            .Select(Path.GetFileNameWithoutExtension)
            .Where(x => !string.IsNullOrWhiteSpace(x))
            .Distinct(StringComparer.Ordinal)
            .OrderBy(x => x, StringComparer.Ordinal)
            .ToList()!;

    internal static string? ResolveOwnerFromTable(string table)
    {
        foreach (var pair in TableOwnerByPrefix)
        {
            if (table.StartsWith(pair.Key, StringComparison.OrdinalIgnoreCase))
                return pair.Value;
        }

        return null;
    }

    internal static IReadOnlySet<string> GetAllowedForeignDeps(string infrastructureProjectName)
        => AllowedForeignDepsByInfrastructureProject.TryGetValue(infrastructureProjectName, out var allowed)
            ? allowed
            : new HashSet<string>(StringComparer.Ordinal);

    internal sealed record ModuleManifest(
        string ModuleName,
        string DomainProject,
        string ApplicationProject,
        string InfrastructureProject,
        string ApiProject);
}
