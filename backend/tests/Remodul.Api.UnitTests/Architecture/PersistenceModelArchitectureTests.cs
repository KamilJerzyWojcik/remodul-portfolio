using System.Reflection;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Metadata;
using Remodul.Api.Infrastructure.Persistence;
using Remodul.Directories.Infrastructure;
using Remodul.Iam.Infrastructure;
using Remodul.Notifications.Infrastructure;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Api.UnitTests.Architecture;

public sealed class PersistenceModelArchitectureTests
{
    [Fact]
    public void RemodulDbContext_Is_A_Thin_Composition_Root()
    {
        var contextType = typeof(RemodulDbContext);
        var publicDbSets = contextType
            .GetProperties(BindingFlags.Instance | BindingFlags.Public | BindingFlags.DeclaredOnly)
            .Where(x => x.PropertyType.IsGenericType
                        && x.PropertyType.GetGenericTypeDefinition() == typeof(DbSet<>))
            .Select(x => x.Name)
            .ToList();

        var saveOverrides = contextType
            .GetMethods(BindingFlags.Instance | BindingFlags.Public | BindingFlags.NonPublic | BindingFlags.DeclaredOnly)
            .Where(x => x.Name is nameof(DbContext.SaveChanges) or nameof(DbContext.SaveChangesAsync))
            .Select(x => x.ToString())
            .ToList();

        var contextPath = RemodulDbContextPath();
        var lineCount = File.ReadLines(contextPath).Count();

        Assert.True(
            lineCount <= 150,
            $"RemodulDbContext should stay below 150 lines and only compose model groups. Actual: {lineCount}. Plan: {ArchitectureTestCommon.PlanReference}");
        Assert.True(
            publicDbSets.Count == 0,
            $"RemodulDbContext should not expose public DbSet properties. Use DbContext.Set<TEntity>() or module-owned ports instead. Plan: {ArchitectureTestCommon.PlanReference}{Environment.NewLine}" +
            string.Join(Environment.NewLine, publicDbSets));
        Assert.True(
            saveOverrides.Count == 0,
            $"RemodulDbContext should not override SaveChanges/SaveChangesAsync. Domain metadata must be handled by owner stores/use-cases. Plan: {ArchitectureTestCommon.PlanReference}{Environment.NewLine}" +
            string.Join(Environment.NewLine, saveOverrides));
    }

    [Fact]
    public void RemodulDbContext_Does_Not_Contain_Inline_Entity_Mapping_Or_Foreman_Metadata_Logic()
    {
        var source = File.ReadAllText(RemodulDbContextPath());
        var forbiddenFragments = new[]
        {
            "modelBuilder.Entity<",
            "ForemanHistoryMetadataReader",
            "ApplyForemanHistoryMetadata",
            "ChangeTracker.Entries<OrderV2HistoryEntryEntity>",
        };

        var violations = forbiddenFragments
            .Where(fragment => source.Contains(fragment, StringComparison.Ordinal))
            .ToList();

        Assert.True(
            violations.Count == 0,
            $"RemodulDbContext must delegate EF mapping to explicit configuration groups and must not own Orders foreman metadata. Plan: {ArchitectureTestCommon.PlanReference}{Environment.NewLine}" +
            string.Join(Environment.NewLine, violations));
    }

    [Fact]
    public void RemodulDbContext_Applies_Explicit_Model_Groups_In_Stable_Order()
    {
        var source = File.ReadAllText(RemodulDbContextPath());
        var expectedCalls = new[]
        {
            "ApplyIamPersistenceModel",
            "ApplyCollaborationPersistenceModel",
            "ApplyDirectoriesPersistenceModel",
            "ApplyOrdersPersistenceModel",
            "ApplyNotificationsPersistenceModel",
            "ApplyRemodulCrossModuleRelationships",
        };

        var missingCalls = expectedCalls
            .Where(call => !source.Contains(call, StringComparison.Ordinal))
            .ToList();
        var callIndexes = expectedCalls
            .Select(call => source.IndexOf(call, StringComparison.Ordinal))
            .ToList();
        var hasStableOrder = callIndexes.Zip(callIndexes.Skip(1), (left, right) => left < right).All(x => x);

        Assert.True(
            missingCalls.Count == 0,
            $"RemodulDbContext must apply named model groups explicitly. Plan: {ArchitectureTestCommon.PlanReference}{Environment.NewLine}" +
            string.Join(Environment.NewLine, missingCalls));
        Assert.True(
            hasStableOrder,
            $"RemodulDbContext must apply model groups in stable module order: IAM, Collaboration, Directories, Orders, Notifications, cross-module. Plan: {ArchitectureTestCommon.PlanReference}");
    }

    [Fact]
    public void Iam_Infrastructure_Does_Not_Keep_Directories_Shadow_Entities()
    {
        var root = ArchitectureTestCommon.FindRepositoryRoot();
        var iamInfrastructureRoot = Path.Combine(ArchitectureTestCommon.BackendSrcRoot(), "Remodul.Iam.Infrastructure");
        var forbiddenTypeNames = IamDirectoriesShadowEntityTypeNames();

        var violations = Directory
            .EnumerateFiles(iamInfrastructureRoot, "*.cs", SearchOption.AllDirectories)
            .SelectMany(file =>
            {
                var relativePath = Path.GetRelativePath(root, file);
                return File.ReadLines(file)
                    .Select((line, index) => new { Line = line, LineNumber = index + 1 })
                    .Where(x => forbiddenTypeNames.Any(typeName => x.Line.Contains(typeName, StringComparison.Ordinal)))
                    .Select(x => $"{relativePath}:{x.LineNumber}: {x.Line.Trim()}");
            })
            .ToList();

        Assert.True(
            violations.Count == 0,
            $"IAM Infrastructure must not keep unused shadow entities over Directories-owned tables. Plan: {ArchitectureTestCommon.PlanReference}{Environment.NewLine}" +
            string.Join(Environment.NewLine, violations));
    }

    [Fact]
    public void Ef_Migration_Metadata_Does_Not_Keep_Iam_Directories_Shadow_EntityTypes()
    {
        var root = ArchitectureTestCommon.FindRepositoryRoot();
        var migrationsRoot = Path.Combine(
            ArchitectureTestCommon.BackendSrcRoot(),
            "Remodul.Api",
            "Infrastructure",
            "Persistence",
            "Migrations");
        var forbiddenTypeNames = IamDirectoriesShadowEntityTypeNames();
        var files = Directory
            .EnumerateFiles(migrationsRoot, "*.Designer.cs", SearchOption.TopDirectoryOnly)
            .Append(Path.Combine(migrationsRoot, "RemodulDbContextModelSnapshot.cs"));

        var violations = files
            .SelectMany(file =>
            {
                var relativePath = Path.GetRelativePath(root, file);
                return File.ReadLines(file)
                    .Select((line, index) => new { Line = line, LineNumber = index + 1 })
                    .Where(x => forbiddenTypeNames.Any(typeName => x.Line.Contains(typeName, StringComparison.Ordinal)))
                    .Select(x => $"{relativePath}:{x.LineNumber}: {x.Line.Trim()}");
            })
            .ToList();

        Assert.True(
            violations.Count == 0,
            $"EF migration metadata must not keep IAM shadow entity types for Directories-owned tables. Plan: {ArchitectureTestCommon.PlanReference}{Environment.NewLine}" +
            string.Join(Environment.NewLine, violations));
    }

    [Fact]
    public void Persistence_Model_Preserves_Critical_Table_Index_ForeignKey_And_CheckConstraint_Metadata()
    {
        var model = BuildRuntimeModel();

        AssertTable<AccountEntity>(model, "iam_accounts", null);
        AssertTable<OrderV2OrderEntity>(model, "orders", "orders");
        AssertTable<OrderV2HistoryEntryEntity>(model, "history", "orders");
        AssertTable<WebPushSubscriptionEntity>(model, "notifications_web_push_subscriptions", null);
        AssertTable<ForemanEntity>(model, "directories_foremen", null);

        AssertUniqueIndex<AccountEntity>(model, nameof(AccountEntity.Login));
        AssertUniqueIndex<OrderV2OrderEntity>(model, nameof(OrderV2OrderEntity.OrderNumber));
        AssertIndex<OrderV2OrderEntity>(
            model,
            nameof(OrderV2OrderEntity.ContractorAccountId),
            nameof(OrderV2OrderEntity.BusinessStatus),
            nameof(OrderV2OrderEntity.ExecutionDate));
        AssertIndex<OrderV2HistoryEntryEntity>(
            model,
            nameof(OrderV2HistoryEntryEntity.OrderId),
            nameof(OrderV2HistoryEntryEntity.EventType),
            nameof(OrderV2HistoryEntryEntity.MutationId));
        AssertIndex<WebPushSubscriptionEntity>(
            model,
            nameof(WebPushSubscriptionEntity.IsActive),
            nameof(WebPushSubscriptionEntity.Endpoint),
            nameof(WebPushSubscriptionEntity.UpdatedAtUtc));

        AssertForeignKey<OrderV2OrderEntity, AccountEntity>(model, nameof(OrderV2OrderEntity.ClientAccountId));
        AssertForeignKey<OrderV2OrderEntity, AccountEntity>(model, nameof(OrderV2OrderEntity.ContractorAccountId));
        AssertForeignKey<OrderV2OrderEntity, AccountEntity>(model, nameof(OrderV2OrderEntity.PartnerId));
        AssertForeignKey<OrderV2HistoryEntryEntity, AccountEntity>(model, nameof(OrderV2HistoryEntryEntity.ActorAccountId));
        AssertForeignKey<ReleaseAnnouncementEntity, AccountEntity>(model, nameof(ReleaseAnnouncementEntity.PublishedByAccountId));
        AssertForeignKey<ForemanEntity, AccountEntity>(model, nameof(ForemanEntity.ContractorAccountId));

        AssertCheckConstraint<OrderV2OrderEntity>(model, "CK_orders_orders_business_status");
        AssertCheckConstraint<OrderV2ActorProfileEntity>(model, "CK_orders_actor_profiles_orders_role");
        AssertCheckConstraint<OrderV2ForemanWorkflowStateEntity>(model, "CK_orders_foreman_workflow_states_current_step");
    }

    [Fact]
    public void Persistence_Model_Does_Not_Contain_Iam_Directories_Shadow_EntityTypes()
    {
        var model = BuildRuntimeModel();
        var entityTypeNames = model.GetEntityTypes().Select(x => x.ClrType.Name).ToHashSet(StringComparer.Ordinal);

        Assert.DoesNotContain("IamDirectoriesBuildingEntity", entityTypeNames);
        Assert.DoesNotContain("IamDirectoriesForemanEntity", entityTypeNames);
        Assert.DoesNotContain("IamDirectoriesForemanBookingEntity", entityTypeNames);
    }

    private static string[] IamDirectoriesShadowEntityTypeNames()
        =>
        [
            "IamDirectoriesBuildingEntity",
            "IamDirectoriesForemanEntity",
            "IamDirectoriesForemanBookingEntity",
        ];

    private static string RemodulDbContextPath()
        => Path.Combine(
            ArchitectureTestCommon.BackendSrcRoot(),
            "Remodul.Api",
            "Infrastructure",
            "Persistence",
            "RemodulDbContext.cs");

    private static IModel BuildRuntimeModel()
    {
        var options = new DbContextOptionsBuilder<RemodulDbContext>()
            .UseNpgsql("Host=localhost;Database=remodul_architecture_model;Username=remodul;Password=remodul")
            .Options;

        using var db = new RemodulDbContext(options);
        return db.GetService<IDesignTimeModel>().Model;
    }

    private static void AssertTable<TEntity>(IModel model, string tableName, string? schema)
    {
        var entity = Entity<TEntity>(model);
        Assert.Equal(tableName, entity.GetTableName());
        Assert.Equal(schema, entity.GetSchema());
    }

    private static void AssertIndex<TEntity>(IModel model, params string[] propertyNames)
    {
        var entity = Entity<TEntity>(model);
        Assert.Contains(
            entity.GetIndexes(),
            index => PropertyNames(index.Properties).SequenceEqual(propertyNames, StringComparer.Ordinal));
    }

    private static void AssertUniqueIndex<TEntity>(IModel model, params string[] propertyNames)
    {
        var entity = Entity<TEntity>(model);
        Assert.Contains(
            entity.GetIndexes(),
            index => index.IsUnique
                     && PropertyNames(index.Properties).SequenceEqual(propertyNames, StringComparer.Ordinal));
    }

    private static void AssertForeignKey<TEntity, TPrincipal>(IModel model, params string[] propertyNames)
    {
        var entity = Entity<TEntity>(model);
        Assert.Contains(
            entity.GetForeignKeys(),
            fk => fk.PrincipalEntityType.ClrType == typeof(TPrincipal)
                  && PropertyNames(fk.Properties).SequenceEqual(propertyNames, StringComparer.Ordinal));
    }

    private static void AssertCheckConstraint<TEntity>(IModel model, string constraintName)
    {
        var entity = Entity<TEntity>(model);
        Assert.Contains(entity.GetCheckConstraints(), constraint => constraint.Name == constraintName);
    }

    private static IEntityType Entity<TEntity>(IModel model)
        => model.FindEntityType(typeof(TEntity))
           ?? throw new InvalidOperationException($"Missing EF entity type: {typeof(TEntity).FullName}");

    private static IEnumerable<string> PropertyNames(IReadOnlyList<IProperty> properties)
        => properties.Select(x => x.Name);
}
