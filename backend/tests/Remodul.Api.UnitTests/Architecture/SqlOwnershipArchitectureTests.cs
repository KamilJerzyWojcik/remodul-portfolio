// Source-of-truth plan reference:
// tasks/plan_dodania_testow_architektonicznych_archunitnet_2026-03-01.md
using System.Text.RegularExpressions;

namespace Remodul.Api.UnitTests.Architecture;

public sealed partial class RuntimeSqlOwnershipArchitectureTests
{
    private static readonly Regex WriteRegex = WriteToOwnerTableRegex();
    private static readonly Regex ReadRegex = ReadFromOwnerTableRegex();
    private static readonly Regex ForeignEntityDbSetReadRegex = ForeignEntityDbSetReadPatternRegex();

    private static readonly IReadOnlyList<WhitelistException> Exceptions =
    [];

    [Fact]
    public void Runtime_sql_write_to_foreign_owner_tables_is_forbidden()
    {
        var root = ArchitectureTestCommon.FindRepositoryRoot();
        var sourceRoot = Path.Combine(root, "backend", "src");
        var allCsFiles = Directory.EnumerateFiles(sourceRoot, "*.cs", SearchOption.AllDirectories)
            .Where(x => !x.Contains($"{Path.DirectorySeparatorChar}bin{Path.DirectorySeparatorChar}", StringComparison.OrdinalIgnoreCase))
            .Where(x => !x.Contains($"{Path.DirectorySeparatorChar}obj{Path.DirectorySeparatorChar}", StringComparison.OrdinalIgnoreCase))
            .Where(x => !x.Contains($"{Path.DirectorySeparatorChar}Migrations{Path.DirectorySeparatorChar}", StringComparison.OrdinalIgnoreCase))
            .ToList();

        var violations = new List<string>();
        foreach (var file in allCsFiles)
        {
            var module = ResolveModuleFromPath(file);
            if (module is null)
                continue;

            var relative = Path.GetRelativePath(root, file);
            var lines = File.ReadAllLines(file);
            for (var i = 0; i < lines.Length; i++)
            {
                var line = lines[i];
                var match = WriteRegex.Match(line);
                if (!match.Success)
                    continue;

                var table = match.Groups["table"].Value;
                var owner = ArchitectureTestCommon.ResolveOwnerFromTable(table);
                if (owner is null || owner == module)
                    continue;

                if (IsWhitelisted(relative, SqlViolationKind.Write, line))
                    continue;

                violations.Add($"{relative}:{i + 1} [{module} -> {owner}] {line.Trim()}");
            }
        }

        Assert.True(
            violations.Count == 0,
            $"Forbidden SQL write to foreign-owner tables detected. Plan: {ArchitectureTestCommon.PlanReference}{Environment.NewLine}" +
            $"{string.Join(Environment.NewLine, violations)}");
    }

    [Fact]
    public void Runtime_sql_read_from_foreign_owner_tables_without_contract_whitelist_is_forbidden()
    {
        var root = ArchitectureTestCommon.FindRepositoryRoot();
        var sourceRoot = Path.Combine(root, "backend", "src");
        var allCsFiles = Directory.EnumerateFiles(sourceRoot, "*.cs", SearchOption.AllDirectories)
            .Where(x => !x.Contains($"{Path.DirectorySeparatorChar}bin{Path.DirectorySeparatorChar}", StringComparison.OrdinalIgnoreCase))
            .Where(x => !x.Contains($"{Path.DirectorySeparatorChar}obj{Path.DirectorySeparatorChar}", StringComparison.OrdinalIgnoreCase))
            .Where(x => !x.Contains($"{Path.DirectorySeparatorChar}Migrations{Path.DirectorySeparatorChar}", StringComparison.OrdinalIgnoreCase))
            .ToList();

        var violations = new List<string>();
        foreach (var file in allCsFiles)
        {
            var module = ResolveModuleFromPath(file);
            if (module is null)
                continue;

            var relative = Path.GetRelativePath(root, file);
            var lines = File.ReadAllLines(file);
            for (var i = 0; i < lines.Length; i++)
            {
                var line = lines[i];
                var match = ReadRegex.Match(line);
                if (!match.Success)
                    continue;

                var table = match.Groups["table"].Value;
                var owner = ArchitectureTestCommon.ResolveOwnerFromTable(table);
                if (owner is null || owner == module)
                    continue;

                if (IsWhitelisted(relative, SqlViolationKind.Read, line))
                    continue;

                violations.Add($"{relative}:{i + 1} [{module} -> {owner}] {line.Trim()}");
            }
        }

        Assert.True(
            violations.Count == 0,
            $"Forbidden SQL read from foreign-owner tables detected. Plan: {ArchitectureTestCommon.PlanReference}{Environment.NewLine}" +
            $"{string.Join(Environment.NewLine, violations)}");
    }

    [Fact]
    public void Runtime_reads_via_foreign_owner_dbset_entities_are_forbidden()
    {
        var root = ArchitectureTestCommon.FindRepositoryRoot();
        var sourceRoot = Path.Combine(root, "backend", "src");
        var allCsFiles = Directory.EnumerateFiles(sourceRoot, "*.cs", SearchOption.AllDirectories)
            .Where(x => !x.Contains($"{Path.DirectorySeparatorChar}bin{Path.DirectorySeparatorChar}", StringComparison.OrdinalIgnoreCase))
            .Where(x => !x.Contains($"{Path.DirectorySeparatorChar}obj{Path.DirectorySeparatorChar}", StringComparison.OrdinalIgnoreCase))
            .Where(x => !x.Contains($"{Path.DirectorySeparatorChar}Migrations{Path.DirectorySeparatorChar}", StringComparison.OrdinalIgnoreCase))
            .ToList();

        var violations = new List<string>();
        foreach (var file in allCsFiles)
        {
            var module = ResolveModuleFromPath(file);
            if (!string.Equals(module, "Orders", StringComparison.Ordinal))
                continue;

            var relative = Path.GetRelativePath(root, file);
            var lines = File.ReadAllLines(file);
            for (var i = 0; i < lines.Length; i++)
            {
                var line = lines[i];
                var match = ForeignEntityDbSetReadRegex.Match(line);
                if (!match.Success)
                    continue;

                violations.Add($"{relative}:{i + 1} [Orders -> foreign-owner] {line.Trim()}");
            }
        }

        Assert.True(
            violations.Count == 0,
            $"Forbidden runtime reads through foreign-owner DbSet entities detected. Plan: {ArchitectureTestCommon.PlanReference}{Environment.NewLine}" +
            $"{string.Join(Environment.NewLine, violations)}");
    }

    private static bool IsWhitelisted(string relativePath, SqlViolationKind kind, string line)
        => Exceptions.Any(x =>
            x.Kind == kind &&
            string.Equals(Normalize(relativePath), Normalize(x.RelativePath), StringComparison.OrdinalIgnoreCase) &&
            line.Contains(x.Pattern, StringComparison.OrdinalIgnoreCase));

    private static string? ResolveModuleFromPath(string filePath)
    {
        if (filePath.Contains($"{Path.DirectorySeparatorChar}Remodul.Iam.Infrastructure{Path.DirectorySeparatorChar}", StringComparison.OrdinalIgnoreCase))
            return "Iam";
        if (filePath.Contains($"{Path.DirectorySeparatorChar}Remodul.Collaboration.Infrastructure{Path.DirectorySeparatorChar}", StringComparison.OrdinalIgnoreCase))
            return "Collaboration";
        if (filePath.Contains($"{Path.DirectorySeparatorChar}Remodul.Directories.Infrastructure{Path.DirectorySeparatorChar}", StringComparison.OrdinalIgnoreCase))
            return "Directories";
        if (filePath.Contains($"{Path.DirectorySeparatorChar}Remodul.Notifications.Infrastructure{Path.DirectorySeparatorChar}", StringComparison.OrdinalIgnoreCase))
            return "Notifications";
        if (filePath.Contains($"{Path.DirectorySeparatorChar}Remodul.Orders.Infrastructure{Path.DirectorySeparatorChar}", StringComparison.OrdinalIgnoreCase))
            return "Orders";

        return null;
    }

    private static string Normalize(string path) => path.Replace('\\', '/');

    [GeneratedRegex(@"\b(?:INSERT\s+INTO|UPDATE|DELETE\s+FROM)\s+(?<table>(?:orders\.[a-z_]+|iam_accounts|collaboration_[a-z_]+|directories_[a-z_]+|notifications_[a-z_]+))", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex WriteToOwnerTableRegex();

    [GeneratedRegex(@"\b(?:FROM|JOIN)\s+(?<table>(?:orders\.[a-z_]+|iam_accounts|collaboration_[a-z_]+|directories_[a-z_]+|notifications_[a-z_]+))", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex ReadFromOwnerTableRegex();

    [GeneratedRegex(@"db\.Set<\s*(?:OrdersIamAccountEntity|OrdersCollaborationPartnershipEntity|OrdersCollaborationContractEntity)\s*>", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex ForeignEntityDbSetReadPatternRegex();

    private enum SqlViolationKind
    {
        Read,
        Write,
    }

    private sealed record WhitelistException(string RelativePath, SqlViolationKind Kind, string Pattern, string Reason);
}
