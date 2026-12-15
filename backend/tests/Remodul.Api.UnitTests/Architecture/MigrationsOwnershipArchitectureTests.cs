// Source-of-truth plan reference:
// tasks/plan_dodania_testow_architektonicznych_archunitnet_2026-03-01.md
using System.Text.RegularExpressions;

namespace Remodul.Api.UnitTests.Architecture;

public sealed partial class MigrationsOwnershipArchitectureTests
{
    private static readonly Regex WriteRegex = WriteToOwnerTableRegex();
    private static readonly Regex ReadRegex = ReadFromOwnerTableRegex();

    private static readonly IReadOnlyList<MigrationWhitelistException> Exceptions =
    [
        new(
            RelativePath: Path.Combine("backend", "src", "Remodul.Api", "Infrastructure", "Persistence", "Migrations", "20260212125606_20260212141000_Collaboration_Contract_Draft_Lifecycle.cs"),
            Kind: SqlViolationKind.Write,
            Pattern: "UPDATE collaboration_contracts",
            Owner: "Collaboration",
            Reason: "Historyczna migracja lifecycle kontraktu."),
        new(
            RelativePath: Path.Combine("backend", "src", "Remodul.Api", "Infrastructure", "Persistence", "Migrations", "20260223205213_Orders_PartnerAsIamOnly.cs"),
            Kind: SqlViolationKind.Write,
            Pattern: "INSERT INTO iam_accounts",
            Owner: "Iam",
            Reason: "Historyczna migracja partner->IAM."),
        new(
            RelativePath: Path.Combine("backend", "src", "Remodul.Api", "Infrastructure", "Persistence", "Migrations", "20260223205213_Orders_PartnerAsIamOnly.cs"),
            Kind: SqlViolationKind.Write,
            Pattern: "UPDATE orders.actor_profiles",
            Owner: "Orders",
            Reason: "Historyczna migracja partner->IAM."),
        new(
            RelativePath: Path.Combine("backend", "src", "Remodul.Api", "Infrastructure", "Persistence", "Migrations", "20260223205213_Orders_PartnerAsIamOnly.cs"),
            Kind: SqlViolationKind.Write,
            Pattern: "INSERT INTO orders.actor_profiles",
            Owner: "Orders",
            Reason: "Historyczna migracja partner->IAM."),
        new(
            RelativePath: Path.Combine("backend", "src", "Remodul.Api", "Infrastructure", "Persistence", "Migrations", "20260223205213_Orders_PartnerAsIamOnly.cs"),
            Kind: SqlViolationKind.Write,
            Pattern: "UPDATE orders.orders",
            Owner: "Orders",
            Reason: "Historyczna migracja partner->IAM."),
        new(
            RelativePath: Path.Combine("backend", "src", "Remodul.Api", "Infrastructure", "Persistence", "Migrations", "20260224233500_OrdersV2_RemoveAggregateToRemain.cs"),
            Kind: SqlViolationKind.Write,
            Pattern: "UPDATE orders.history",
            Owner: "Orders",
            Reason: "Historyczna migracja cleanup aggregate."),
        new(
            RelativePath: Path.Combine("backend", "src", "Remodul.Api", "Infrastructure", "Persistence", "Migrations", "20260223205213_Orders_PartnerAsIamOnly.cs"),
            Kind: SqlViolationKind.Read,
            Pattern: "FROM orders.partners",
            Owner: "Orders",
            Reason: "Historyczna migracja partner->IAM."),
        new(
            RelativePath: Path.Combine("backend", "src", "Remodul.Api", "Infrastructure", "Persistence", "Migrations", "20260223205213_Orders_PartnerAsIamOnly.cs"),
            Kind: SqlViolationKind.Read,
            Pattern: "JOIN iam_accounts",
            Owner: "Iam",
            Reason: "Historyczna migracja partner->IAM."),
        new(
            RelativePath: Path.Combine("backend", "src", "Remodul.Api", "Infrastructure", "Persistence", "Migrations", "20260223205213_Orders_PartnerAsIamOnly.cs"),
            Kind: SqlViolationKind.Read,
            Pattern: "LEFT JOIN iam_accounts",
            Owner: "Iam",
            Reason: "Historyczna migracja partner->IAM."),
        new(
            RelativePath: Path.Combine("backend", "src", "Remodul.Api", "Infrastructure", "Persistence", "Migrations", "20260223205213_Orders_PartnerAsIamOnly.cs"),
            Kind: SqlViolationKind.Read,
            Pattern: "FROM orders.orders",
            Owner: "Orders",
            Reason: "Historyczna migracja partner->IAM."),
        new(
            RelativePath: Path.Combine("backend", "src", "Remodul.Api", "Infrastructure", "Persistence", "Migrations", "20260223205213_Orders_PartnerAsIamOnly.cs"),
            Kind: SqlViolationKind.Read,
            Pattern: "LEFT JOIN orders.actor_profiles",
            Owner: "Orders",
            Reason: "Historyczna migracja partner->IAM."),
        new(
            RelativePath: Path.Combine("backend", "src", "Remodul.Api", "Infrastructure", "Persistence", "Migrations", "20260301160000_Orders_TypedEnums_CompatV2.cs"),
            Kind: SqlViolationKind.Write,
            Pattern: "UPDATE orders.actor_profiles",
            Owner: "Orders",
            Reason: "Backfill compat column OrdersRole_v2."),
        new(
            RelativePath: Path.Combine("backend", "src", "Remodul.Api", "Infrastructure", "Persistence", "Migrations", "20260301160000_Orders_TypedEnums_CompatV2.cs"),
            Kind: SqlViolationKind.Write,
            Pattern: "UPDATE orders.orders SET \"FormStage_v2\"",
            Owner: "Orders",
            Reason: "Backfill compat column FormStage_v2."),
        new(
            RelativePath: Path.Combine("backend", "src", "Remodul.Api", "Infrastructure", "Persistence", "Migrations", "20260301160000_Orders_TypedEnums_CompatV2.cs"),
            Kind: SqlViolationKind.Write,
            Pattern: "UPDATE orders.orders SET \"BusinessStatus_v2\"",
            Owner: "Orders",
            Reason: "Backfill compat column BusinessStatus_v2."),
        new(
            RelativePath: Path.Combine("backend", "src", "Remodul.Api", "Infrastructure", "Persistence", "Migrations", "20260301160000_Orders_TypedEnums_CompatV2.cs"),
            Kind: SqlViolationKind.Write,
            Pattern: "UPDATE orders.exception_decisions",
            Owner: "Orders",
            Reason: "Backfill compat column Decision_v2."),
        new(
            RelativePath: Path.Combine("backend", "src", "Remodul.Api", "Infrastructure", "Persistence", "Migrations", "20260301160000_Orders_TypedEnums_CompatV2.cs"),
            Kind: SqlViolationKind.Write,
            Pattern: "UPDATE orders.subcontractor_assignments",
            Owner: "Orders",
            Reason: "Backfill compat column CrewStatus_v2."),
        new(
            RelativePath: Path.Combine("backend", "src", "Remodul.Api", "Infrastructure", "Persistence", "Migrations", "20260401223324_Orders_OrderOwnedLocation.cs"),
            Kind: SqlViolationKind.Write,
            Pattern: "UPDATE orders.orders",
            Owner: "Orders",
            Reason: "Backfill order-owned location from legacy OrderCreated payload."),
        new(
            RelativePath: Path.Combine("backend", "src", "Remodul.Api", "Infrastructure", "Persistence", "Migrations", "20260401223324_Orders_OrderOwnedLocation.cs"),
            Kind: SqlViolationKind.Read,
            Pattern: "FROM orders.history",
            Owner: "Orders",
            Reason: "Read legacy OrderCreated payload for location backfill."),
        new(
            RelativePath: Path.Combine("backend", "src", "Remodul.Api", "Infrastructure", "Persistence", "Migrations", "20260404112258_Iam_AccountKind_ActorClassification.cs"),
            Kind: SqlViolationKind.Read,
            Pattern: "FROM orders.actor_profiles AS profile",
            Owner: "Orders",
            Reason: "Historyczny backfill klasyfikacji IAM czyta projection model Orders."),
        new(
            RelativePath: Path.Combine("backend", "src", "Remodul.Api", "Infrastructure", "Persistence", "Migrations", "20260518150000_Orders_WorkerIamBackfill.cs"),
            Kind: SqlViolationKind.Write,
            Pattern: "INSERT INTO iam_accounts",
            Owner: "Iam",
            Reason: "Jednorazowy backfill legacy workers do kont IAM."),
        new(
            RelativePath: Path.Combine("backend", "src", "Remodul.Api", "Infrastructure", "Persistence", "Migrations", "20260518150000_Orders_WorkerIamBackfill.cs"),
            Kind: SqlViolationKind.Write,
            Pattern: "INSERT INTO orders.actor_profiles",
            Owner: "Orders",
            Reason: "Jednorazowy backfill profili Orders dla legacy workers po utworzeniu kont IAM."),
        new(
            RelativePath: Path.Combine("backend", "src", "Remodul.Api", "Infrastructure", "Persistence", "Migrations", "20260518150000_Orders_WorkerIamBackfill.cs"),
            Kind: SqlViolationKind.Read,
            Pattern: "FROM orders.workers w",
            Owner: "Orders",
            Reason: "Jednorazowy odczyt legacy workers do backfillu IAM/Orders."),
        new(
            RelativePath: Path.Combine("backend", "src", "Remodul.Api", "Infrastructure", "Persistence", "Migrations", "20260518150000_Orders_WorkerIamBackfill.cs"),
            Kind: SqlViolationKind.Read,
            Pattern: "FROM iam_accounts existing",
            Owner: "Iam",
            Reason: "Idempotencja backfillu kont IAM dla legacy workers."),
        new(
            RelativePath: Path.Combine("backend", "src", "Remodul.Api", "Infrastructure", "Persistence", "Migrations", "20260518150000_Orders_WorkerIamBackfill.cs"),
            Kind: SqlViolationKind.Read,
            Pattern: "JOIN iam_accounts account",
            Owner: "Iam",
            Reason: "Powiazanie profili Orders z kontami IAM utworzonymi przez backfill."),
        new(
            RelativePath: Path.Combine("backend", "src", "Remodul.Api", "Infrastructure", "Persistence", "Migrations", "20260518150000_Orders_WorkerIamBackfill.cs"),
            Kind: SqlViolationKind.Read,
            Pattern: "FROM orders.actor_profiles profile",
            Owner: "Orders",
            Reason: "Idempotencja backfillu profili Orders dla legacy workers."),
        new(
            RelativePath: Path.Combine("backend", "src", "Remodul.Api", "Infrastructure", "Persistence", "Migrations", "20260519071927_Orders_ForemanHistoryMetadata.cs"),
            Kind: SqlViolationKind.Write,
            Pattern: "UPDATE orders.history",
            Owner: "Orders",
            Reason: "Jednorazowy backfill queryable metadata dla Orders-owned foreman history."),
        new(
            RelativePath: Path.Combine("backend", "src", "Remodul.Api", "Infrastructure", "Persistence", "Migrations", "20260519071927_Orders_ForemanHistoryMetadata.cs"),
            Kind: SqlViolationKind.Read,
            Pattern: "FROM orders.history",
            Owner: "Orders",
            Reason: "Jednorazowy odczyt Orders-owned foreman history payload do backfillu metadata."),
        new(
            RelativePath: Path.Combine("backend", "src", "Remodul.Api", "Infrastructure", "Persistence", "Migrations", "20260519162943_Orders_ForemanMutationLog.cs"),
            Kind: SqlViolationKind.Write,
            Pattern: "INSERT INTO orders.foreman_mutation_log",
            Owner: "Orders",
            Reason: "Jednorazowy backfill Orders-owned foreman mutation ledger z historii."),
        new(
            RelativePath: Path.Combine("backend", "src", "Remodul.Api", "Infrastructure", "Persistence", "Migrations", "20260519162943_Orders_ForemanMutationLog.cs"),
            Kind: SqlViolationKind.Read,
            Pattern: "FROM orders.history",
            Owner: "Orders",
            Reason: "Jednorazowy odczyt Orders-owned foreman history do kanonicznego mutation ledger."),
        new(
            RelativePath: Path.Combine("backend", "src", "Remodul.Api", "Infrastructure", "Persistence", "Migrations", "20260530210233_Orders_AddWarehouseDeliveryObjectDestination.cs"),
            Kind: SqlViolationKind.Write,
            Pattern: "INSERT INTO orders.warehouse_delivery_objects",
            Owner: "Orders",
            Reason: "Jednorazowy backfill Orders-owned obiektow utylizacji z historii zlecen."),
        new(
            RelativePath: Path.Combine("backend", "src", "Remodul.Api", "Infrastructure", "Persistence", "Migrations", "20260530210233_Orders_AddWarehouseDeliveryObjectDestination.cs"),
            Kind: SqlViolationKind.Write,
            Pattern: "DELETE FROM orders.warehouse_delivery_objects",
            Owner: "Orders",
            Reason: "Down migration usuwa wygenerowane rekordy utylizacji z Orders-owned table."),
        new(
            RelativePath: Path.Combine("backend", "src", "Remodul.Api", "Infrastructure", "Persistence", "Migrations", "20260530210233_Orders_AddWarehouseDeliveryObjectDestination.cs"),
            Kind: SqlViolationKind.Read,
            Pattern: "FROM orders.history",
            Owner: "Orders",
            Reason: "Jednorazowy odczyt Orders-owned historii do backfillu destination."),
        new(
            RelativePath: Path.Combine("backend", "src", "Remodul.Api", "Infrastructure", "Persistence", "Migrations", "20260530210233_Orders_AddWarehouseDeliveryObjectDestination.cs"),
            Kind: SqlViolationKind.Read,
            Pattern: "FROM orders.warehouse_delivery_objects",
            Owner: "Orders",
            Reason: "Idempotencja backfillu Orders-owned destination."),
        new(
            RelativePath: Path.Combine("backend", "src", "Remodul.Api", "Infrastructure", "Persistence", "Migrations", "20260530210233_Orders_AddWarehouseDeliveryObjectDestination.cs"),
            Kind: SqlViolationKind.Read,
            Pattern: "JOIN orders.orders",
            Owner: "Orders",
            Reason: "Backfill kopiuje tenant scope z Orders-owned zlecen."),
        new(
            RelativePath: Path.Combine("backend", "src", "Remodul.Api", "Infrastructure", "Persistence", "Migrations", "20260530210233_Orders_AddWarehouseDeliveryObjectDestination.cs"),
            Kind: SqlViolationKind.Read,
            Pattern: "DELETE FROM orders.warehouse_delivery_objects",
            Owner: "Orders",
            Reason: "Regex read gate lapie FROM w down migration DELETE na Orders-owned table."),
        new(
            RelativePath: Path.Combine("backend", "src", "Remodul.Api", "Infrastructure", "Persistence", "Migrations", "20260531222500_Orders_AddCreatedBySpecialistAccountId.cs"),
            Kind: SqlViolationKind.Write,
            Pattern: "UPDATE orders.orders",
            Owner: "Orders",
            Reason: "Jednorazowy backfill CreatedBySpecialistAccountId na Orders-owned zleceniach."),
        new(
            RelativePath: Path.Combine("backend", "src", "Remodul.Api", "Infrastructure", "Persistence", "Migrations", "20260531222500_Orders_AddCreatedBySpecialistAccountId.cs"),
            Kind: SqlViolationKind.Read,
            Pattern: "FROM orders.history",
            Owner: "Orders",
            Reason: "Jednorazowy odczyt Orders-owned OrderCreated payload do backfillu wystawcy."),
    ];

    [Fact]
    public void Migrations_sql_write_to_owner_tables_requires_explicit_whitelist()
    {
        var (root, files) = GetMigrationFiles();
        var violations = new List<string>();

        foreach (var file in files)
        {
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
                if (owner is null)
                    continue;

                if (IsWhitelisted(relative, SqlViolationKind.Write, line, owner))
                    continue;

                violations.Add($"{relative}:{i + 1} [{owner}] {line.Trim()}");
            }
        }

        Assert.True(
            violations.Count == 0,
            $"Migration write to owner tables is forbidden without whitelist. Plan: {ArchitectureTestCommon.PlanReference}{Environment.NewLine}" +
            $"{string.Join(Environment.NewLine, violations)}");
    }

    [Fact]
    public void Migrations_sql_read_from_owner_tables_requires_explicit_whitelist()
    {
        var (root, files) = GetMigrationFiles();
        var violations = new List<string>();

        foreach (var file in files)
        {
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
                if (owner is null)
                    continue;

                if (IsWhitelisted(relative, SqlViolationKind.Read, line, owner))
                    continue;

                violations.Add($"{relative}:{i + 1} [{owner}] {line.Trim()}");
            }
        }

        Assert.True(
            violations.Count == 0,
            $"Migration read from owner tables is forbidden without whitelist. Plan: {ArchitectureTestCommon.PlanReference}{Environment.NewLine}" +
            $"{string.Join(Environment.NewLine, violations)}");
    }

    private static (string Root, IReadOnlyList<string> Files) GetMigrationFiles()
    {
        var root = ArchitectureTestCommon.FindRepositoryRoot();
        var migrationRoot = Path.Combine(root, "backend", "src", "Remodul.Api", "Infrastructure", "Persistence", "Migrations");
        var files = Directory.EnumerateFiles(migrationRoot, "*.cs", SearchOption.TopDirectoryOnly).ToList();
        return (root, files);
    }

    private static bool IsWhitelisted(string relativePath, SqlViolationKind kind, string line, string owner)
        => Exceptions.Any(x =>
            x.Kind == kind
            && string.Equals(Normalize(relativePath), Normalize(x.RelativePath), StringComparison.OrdinalIgnoreCase)
            && string.Equals(x.Owner, owner, StringComparison.Ordinal)
            && line.Contains(x.Pattern, StringComparison.OrdinalIgnoreCase));

    private static string Normalize(string path) => path.Replace('\\', '/');

    [GeneratedRegex(@"\b(?:INSERT\s+INTO|UPDATE|DELETE\s+FROM)\s+(?<table>(?:orders\.[a-z_]+|iam_accounts|collaboration_[a-z_]+|directories_[a-z_]+|notifications_[a-z_]+))", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex WriteToOwnerTableRegex();

    [GeneratedRegex(@"\b(?:FROM|JOIN)\s+(?<table>(?:orders\.[a-z_]+|iam_accounts|collaboration_[a-z_]+|directories_[a-z_]+|notifications_[a-z_]+))", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex ReadFromOwnerTableRegex();

    private enum SqlViolationKind
    {
        Read,
        Write,
    }

    private sealed record MigrationWhitelistException(
        string RelativePath,
        SqlViolationKind Kind,
        string Pattern,
        string Owner,
        string Reason);
}
