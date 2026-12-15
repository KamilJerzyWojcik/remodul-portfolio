using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;
using Remodul.Iam.Infrastructure;
using Remodul.Api.Infrastructure.Persistence;
using Remodul.Iam.Domain;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Api.IntegrationTests;

public sealed class OrdersV2SchemaTests(PostgresDatabaseFixture fixture) : IClassFixture<PostgresDatabaseFixture>
{
    private readonly PostgresDatabaseFixture _fixture = fixture;
    private const string LegacyTargetMigration = "20260212125606_20260212141000_Collaboration_Contract_Draft_Lifecycle";
    private const string BeforeWorkerIamBackfillMigration = "20260512121921_Orders_PersonnelProfileContacts";
    private const string BeforeWarehouseDestinationMigration = "20260527054749_Orders_AddCreatedByRoleToWarehouseDeliveryObjects";
    private static readonly string TestDbHost = Environment.GetEnvironmentVariable("REMODUL_TEST_DB_HOST") ?? "localhost";
    private static readonly int TestDbPort = int.TryParse(Environment.GetEnvironmentVariable("REMODUL_TEST_DB_PORT"), out var parsedPort) ? parsedPort : 5432;
    private static readonly string TestDbUser = Environment.GetEnvironmentVariable("REMODUL_TEST_DB_USER") ?? "remodul";
    private static readonly string TestDbPassword = Environment.GetEnvironmentVariable("REMODUL_TEST_DB_PASSWORD") ?? "remodul";
    private static readonly string TestDbAdminDatabase = Environment.GetEnvironmentVariable("REMODUL_TEST_DB_ADMIN_DATABASE") ?? "postgres";

    [Fact]
    public async Task Orders_tables_exist_after_migration()
    {
        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();

        var requiredTables = new[]
        {
            "orders",
            "exception_decisions",
            "subcontractors",
            "workers",
            "subcontractor_assignments",
            "foreman_workflow_states",
            "history",
        };

        foreach (var table in requiredTables)
        {
            var exists = await db.Database.SqlQueryRaw<int>(
                """
                SELECT 1
                FROM information_schema.tables
                WHERE table_schema = 'orders' AND table_name = {0}
                """,
                table).AnyAsync();

            Assert.True(exists, $"Expected table '{table}' to exist.");
        }
    }

    [Fact]
    public async Task Missing_partner_account_cannot_be_referenced_by_order()
    {
        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();

        var clientAccountId = Guid.NewGuid();
        var contractorAccountId = Guid.NewGuid();
        var partnerId = Guid.NewGuid();
        var orderId = Guid.NewGuid();

        db.Set<AccountEntity>().AddRange(
            new AccountEntity
            {
                Id = clientAccountId,
                CompanyName = "Client v2",
                Login = $"client_v2_{Guid.NewGuid():N}",
                PasswordHash = "hash",
                Role = AccountRole.Client,
                Status = AccountStatus.Active,
            },
            new AccountEntity
            {
                Id = contractorAccountId,
                CompanyName = "Contractor v2",
                Login = $"contractor_v2_{Guid.NewGuid():N}",
                PasswordHash = "hash",
                Role = AccountRole.Contractor,
                Status = AccountStatus.Active,
            });

        await db.SaveChangesAsync();

        await Assert.ThrowsAnyAsync<Exception>(async () =>
        {
            await db.Database.ExecuteSqlRawAsync(
                """
                INSERT INTO orders.orders
                    ("Id", "OrderNumber", "OrderType", "ClientAccountId", "ContractorAccountId", "PartnerId", "ExecutionDate", "FormStage", "BusinessStatus", "ExceptionMode", "Penalty72hApplied", "CreatedAt")
                VALUES
                    ({0}, 'ZLCV2-RED-001', 'Demontaz', {1}, {2}, {3}, DATE '2026-04-01', 'Inicjalizacja', 'Draft', FALSE, FALSE, NOW())
                """,
                orderId,
                clientAccountId,
                contractorAccountId,
                partnerId);
        });
    }

    [Fact]
    public async Task Subcontractor_assignment_is_tenant_scoped_by_database_constraints_in_orders_schema()
    {
        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();

        var clientAccountId = Guid.NewGuid();
        var contractorA = Guid.NewGuid();
        var contractorB = Guid.NewGuid();
        var partnerId = Guid.NewGuid();
        var orderId = Guid.NewGuid();
        var subcontractorId = Guid.NewGuid();

        db.Set<AccountEntity>().AddRange(
            new AccountEntity
            {
                Id = clientAccountId,
                CompanyName = "Client v2",
                Login = $"client_v2_{Guid.NewGuid():N}",
                PasswordHash = "hash",
                Role = AccountRole.Client,
                Status = AccountStatus.Active,
            },
            new AccountEntity
            {
                Id = contractorA,
                CompanyName = "Contractor A",
                Login = $"contractor_a_{Guid.NewGuid():N}",
                PasswordHash = "hash",
                Role = AccountRole.Contractor,
                Status = AccountStatus.Active,
            },
            new AccountEntity
            {
                Id = contractorB,
                CompanyName = "Contractor B",
                Login = $"contractor_b_{Guid.NewGuid():N}",
                PasswordHash = "hash",
                Role = AccountRole.Contractor,
                Status = AccountStatus.Active,
            });

        await db.SaveChangesAsync();

        db.Set<AccountEntity>().Add(new AccountEntity
        {
            Id = partnerId,
            CompanyName = "Jan Partner",
            Login = $"partner_{Guid.NewGuid():N}@example.com",
            PasswordHash = "hash",
            Role = AccountRole.Client,
            Status = AccountStatus.Active,
        });
        await db.SaveChangesAsync();

        await db.Database.ExecuteSqlRawAsync(
            """
            INSERT INTO orders.orders
                ("Id", "OrderNumber", "OrderType", "ClientAccountId", "ContractorAccountId", "PartnerId", "ExecutionDate", "FormStage", "BusinessStatus", "ExceptionMode", "Penalty72hApplied", "CreatedAt")
            VALUES
                ({0}, 'ZLCV2-RED-002', 'Demontaz', {1}, {2}, {3}, DATE '2026-04-02', 'Inicjalizacja', 'Draft', FALSE, FALSE, NOW())
            """,
            orderId,
            clientAccountId,
            contractorA,
            partnerId);

        await db.Database.ExecuteSqlRawAsync(
            """
            INSERT INTO orders.subcontractors
                ("Id", "ContractorAccountId", "FirstName", "LastName", "Phone", "Email", "PasswordHash", "IsActive", "CreatedAt")
            VALUES
                ({0}, {1}, 'Anna', 'Sub', '+48200200200', 'anna.sub@example.com', 'hash', TRUE, NOW())
            """,
            subcontractorId,
            contractorB);

        await Assert.ThrowsAnyAsync<Exception>(async () =>
        {
            await db.Database.ExecuteSqlRawAsync(
                """
                INSERT INTO orders.subcontractor_assignments
                    ("Id", "OrderId", "ContractorAccountId", "SubcontractorId", "AssignedAt", "CrewStatus")
                VALUES
                    ({0}, {1}, {2}, {3}, NOW(), 'Pending')
                """,
                Guid.NewGuid(),
                orderId,
                contractorA,
                subcontractorId);
        });
    }

    [Fact]
    public async Task Orders_v2_migration_removes_legacy_order_tables_after_upgrade()
    {
        var databaseName = $"remodul_it_legacy_upgrade_{Guid.NewGuid():N}";
        var connectionString = BuildConnectionString(databaseName);

        await CreateDatabaseAsync(databaseName);

        try
        {
            var options = new DbContextOptionsBuilder<RemodulDbContext>()
                .UseNpgsql(connectionString)
                .Options;

            await using var db = new RemodulDbContext(options);
            await db.Database.MigrateAsync(LegacyTargetMigration);

            var clientAccountId = Guid.NewGuid();
            var contractorAccountId = Guid.NewGuid();
            var partnershipId = Guid.NewGuid();
            var buildingId = Guid.NewGuid();
            var orderId = Guid.NewGuid();

            await db.Database.ExecuteSqlRawAsync(
                """
                INSERT INTO iam_accounts ("Id", "CompanyName", "Login", "PasswordHash", "Role", "Status")
                VALUES
                    ({0}, 'Legacy Client', {1}, 'hash', 2, 1),
                    ({2}, 'Legacy Contractor', {3}, 'hash', 3, 1);

                INSERT INTO collaboration_partnerships ("Id", "ClientAccountId", "ContractorAccountId", "IsArchived")
                VALUES ({4}, {0}, {2}, FALSE);

                INSERT INTO directories_buildings
                    ("Id", "ClientAccountId", "Title", "Address", "City", "InternalNumber", "FranchiseeFirstName", "FranchiseeLastName", "FranchiseePhone", "PartnerFirstName", "PartnerLastName", "PartnerPhone")
                VALUES
                    ({5}, {0}, 'Legacy Building', 'Street 1', 'Warsaw', 'INT-1', 'Ala', 'Nowak', '+48111111111', 'Jan', 'Partner', '+48222222222');

                INSERT INTO collaboration_orders
                    ("Id", "OrderNumber", "PartnershipId", "BuildingId", "ScheduledDate", "Status", "DeviationRequested", "CancellationPenaltyApplied")
                VALUES
                    ({6}, 'LEG-001', {4}, {5}, DATE '2026-04-10', 1, FALSE, FALSE);
                """,
                clientAccountId,
                $"legacy_client_{Guid.NewGuid():N}",
                contractorAccountId,
                $"legacy_contractor_{Guid.NewGuid():N}",
                partnershipId,
                buildingId,
                orderId);

            await db.Database.MigrateAsync();

            var legacyOrdersExists = await db.Database.SqlQueryRaw<int>(
                """
                SELECT 1
                FROM information_schema.tables
                WHERE table_schema = 'public' AND table_name = 'collaboration_orders'
                """).AnyAsync();

            var legacyOrderHistoryExists = await db.Database.SqlQueryRaw<int>(
                """
                SELECT 1
                FROM information_schema.tables
                WHERE table_schema = 'public' AND table_name = 'collaboration_order_history'
                """).AnyAsync();

            var legacyDirectoriesBuildingsExists = await db.Database.SqlQueryRaw<int>(
                """
                SELECT 1
                FROM information_schema.tables
                WHERE table_schema = 'public' AND table_name = 'directories_buildings'
                """).AnyAsync();

            Assert.False(legacyOrdersExists);
            Assert.False(legacyOrderHistoryExists);
            Assert.False(legacyDirectoriesBuildingsExists);
        }
        finally
        {
            await DropDatabaseAsync(databaseName);
        }
    }

    [Fact]
    public async Task Worker_iam_backfill_migration_creates_orders_actor_accounts_for_legacy_workers()
    {
        var databaseName = $"remodul_it_worker_backfill_{Guid.NewGuid():N}";
        var connectionString = BuildConnectionString(databaseName);

        await CreateDatabaseAsync(databaseName);

        try
        {
            var options = new DbContextOptionsBuilder<RemodulDbContext>()
                .UseNpgsql(connectionString)
                .Options;

            await using var db = new RemodulDbContext(options);
            await db.Database.MigrateAsync(BeforeWorkerIamBackfillMigration);

            var contractorAccountId = Guid.NewGuid();
            var workerId = Guid.NewGuid();
            var workerLogin = $"legacy_worker_{Guid.NewGuid():N}@example.com";
            const string passwordHash = "legacy-worker-password-hash";

            await db.Database.ExecuteSqlRawAsync(
                """
                INSERT INTO iam_accounts ("Id", "CompanyName", "Login", "PasswordHash", "Role", "AccountKind", "Status")
                VALUES ({0}, 'Legacy Contractor', {1}, 'tenant-hash', 3, 2, 1);

                INSERT INTO orders.workers
                    ("Id", "ContractorAccountId", "SubcontractorId", "FirstName", "LastName", "Phone", "Email", "PasswordHash", "IsActive", "CreatedAt")
                VALUES
                    ({2}, {0}, NULL, 'Legacy', 'Worker', '+48700111222', {3}, {4}, TRUE, NOW());
                """,
                contractorAccountId,
                $"legacy_contractor_{Guid.NewGuid():N}",
                workerId,
                workerLogin,
                passwordHash);

            await db.Database.MigrateAsync();

            var account = await db.Set<AccountEntity>().AsNoTracking().SingleOrDefaultAsync(x => x.Login == workerLogin);
            Assert.NotNull(account);
            Assert.Equal(AccountRole.Contractor, account.Role);
            Assert.Equal(AccountKind.OrdersActor, account.AccountKind);
            Assert.Equal(AccountStatus.Active, account.Status);
            Assert.Equal(passwordHash, account.PasswordHash);

            var profile = await db.Set<OrderV2ActorProfileEntity>().AsNoTracking().SingleOrDefaultAsync(x => x.AccountId == account.Id);
            Assert.NotNull(profile);
            Assert.Equal("Pracownik", profile.OrdersRole);
            Assert.Equal(contractorAccountId, profile.TenantAccountId);
            Assert.True(profile.IsActive);
        }
        finally
        {
            await DropDatabaseAsync(databaseName);
        }
    }

    [Fact]
    public async Task Worker_iam_backfill_migration_does_not_claim_existing_login_conflicts()
    {
        var databaseName = $"remodul_it_worker_conflict_{Guid.NewGuid():N}";
        var connectionString = BuildConnectionString(databaseName);

        await CreateDatabaseAsync(databaseName);

        try
        {
            var options = new DbContextOptionsBuilder<RemodulDbContext>()
                .UseNpgsql(connectionString)
                .Options;

            await using var db = new RemodulDbContext(options);
            await db.Database.MigrateAsync(BeforeWorkerIamBackfillMigration);

            var contractorAccountId = Guid.NewGuid();
            var existingAccountId = Guid.NewGuid();
            var workerId = Guid.NewGuid();
            var workerLogin = $"legacy_worker_conflict_{Guid.NewGuid():N}@example.com";
            const string existingPasswordHash = "existing-account-password-hash";

            await db.Database.ExecuteSqlRawAsync(
                """
                INSERT INTO iam_accounts ("Id", "CompanyName", "Login", "PasswordHash", "Role", "AccountKind", "Status")
                VALUES
                    ({0}, 'Legacy Contractor', {1}, 'tenant-hash', 3, 2, 1),
                    ({2}, 'Existing Orders Actor', {3}, {4}, 3, 3, 1);

                INSERT INTO orders.workers
                    ("Id", "ContractorAccountId", "SubcontractorId", "FirstName", "LastName", "Phone", "Email", "PasswordHash", "IsActive", "CreatedAt")
                VALUES
                    ({5}, {0}, NULL, 'Legacy', 'Worker', '+48700111222', {3}, 'legacy-worker-password-hash', TRUE, NOW());
                """,
                contractorAccountId,
                $"legacy_contractor_{Guid.NewGuid():N}",
                existingAccountId,
                workerLogin,
                existingPasswordHash,
                workerId);

            await db.Database.MigrateAsync();

            var accounts = await db.Set<AccountEntity>().AsNoTracking().Where(x => x.Login == workerLogin).ToListAsync();
            var account = Assert.Single(accounts);
            Assert.Equal(existingAccountId, account.Id);
            Assert.Equal(existingPasswordHash, account.PasswordHash);

            var claimedProfileExists = await db.Set<OrderV2ActorProfileEntity>()
                .AsNoTracking()
                .AnyAsync(x => x.AccountId == existingAccountId && x.OrdersRole == "Pracownik");
            Assert.False(claimedProfileExists);
        }
        finally
        {
            await DropDatabaseAsync(databaseName);
        }
    }

    [Fact]
    public async Task Warehouse_destination_migration_backfills_disposal_objects_from_latest_coordinator_event()
    {
        var databaseName = $"remodul_it_warehouse_destination_{Guid.NewGuid():N}";
        var connectionString = BuildConnectionString(databaseName);

        await CreateDatabaseAsync(databaseName);

        try
        {
            var options = new DbContextOptionsBuilder<RemodulDbContext>()
                .UseNpgsql(connectionString)
                .Options;

            await using var db = new RemodulDbContext(options);
            await db.Database.MigrateAsync(BeforeWarehouseDestinationMigration);

            var clientAccountId = Guid.NewGuid();
            var contractorAccountId = Guid.NewGuid();
            var partnerId = Guid.NewGuid();
            var orderId = Guid.NewGuid();
            var warehouseObjectId = Guid.NewGuid();

            await db.Database.ExecuteSqlRawAsync(
                """
                INSERT INTO iam_accounts ("Id", "CompanyName", "Login", "PasswordHash", "Role", "AccountKind", "Status")
                VALUES
                    ({0}, 'Client', {1}, 'hash', 2, 2, 1),
                    ({2}, 'Contractor', {3}, 'hash', 3, 2, 1),
                    ({4}, 'Partner', {5}, 'hash', 2, 2, 1);

                INSERT INTO orders.orders
                    ("Id", "OrderNumber", "OrderType", "ClientAccountId", "ContractorAccountId", "PartnerId", "ExecutionDate", "FormStage", "BusinessStatus", "ExceptionMode", "Penalty72hApplied", "CreatedAt")
                VALUES
                    ({6}, 'ZLCV2-DST-001', 'Demontaz', {0}, {2}, {4}, DATE '2026-05-30', 'ZbieranieInformacji', 'DoUzupelnienia', FALSE, FALSE, NOW());

                INSERT INTO orders.warehouse_delivery_objects
                    ("Id", "OrderId", "ContractorAccountId", "Name", "Tag", "Status", "Sequence", "CreatedAt", "CreatedByRole")
                VALUES
                    ({7}, {6}, {2}, 'Klimatyzacja', 'Magazyn klienta', 'Do wysyłki (magazyn klienta)', 0, NOW(), 'coordinator');

                INSERT INTO orders.history
                    ("Id", "OrderId", "OccurredAt", "EventType", "ActorRole", "PayloadJson")
                VALUES
                    ({8}, {6}, NOW(), 'CoordinatorDisposalObjectsUpdated', 'Koordynator', {9});
                """,
                clientAccountId,
                $"client_{Guid.NewGuid():N}",
                contractorAccountId,
                $"contractor_{Guid.NewGuid():N}",
                partnerId,
                $"partner_{Guid.NewGuid():N}",
                orderId,
                warehouseObjectId,
                Guid.NewGuid(),
                """{"disposalObjects":[{"Name":"Stare kasetony","Quantity":2}]}""");

            await db.Database.MigrateAsync();

            var rows = await db.Database.SqlQueryRaw<string>(
                """
                SELECT "Name" || '|' || "TransportToWarehouse"::text || '|' || "Tag" || '|' || "Status" || '|' || "Sequence"::text AS "Value"
                FROM orders.warehouse_delivery_objects
                WHERE "OrderId" = {0}
                ORDER BY "Sequence"
                """,
                orderId).ToListAsync();

            Assert.Equal(
                [
                    "Klimatyzacja|true|Magazyn klienta|Do wysyłki (magazyn klienta)|0",
                    "Stare kasetony 1/2|false|Utylizacja|Do utylizacji|1",
                    "Stare kasetony 2/2|false|Utylizacja|Do utylizacji|2",
                ],
                rows);
        }
        finally
        {
            await DropDatabaseAsync(databaseName);
        }
    }

    private static async Task CreateDatabaseAsync(string databaseName)
    {
        var adminConnectionString = BuildAdminConnectionString();

        await using var connection = new NpgsqlConnection(adminConnectionString);
        await connection.OpenAsync();

        await using var cmd = connection.CreateCommand();
        cmd.CommandText = $"CREATE DATABASE \"{databaseName}\"";
        await cmd.ExecuteNonQueryAsync();
    }

    private static async Task DropDatabaseAsync(string databaseName)
    {
        var adminConnectionString = BuildAdminConnectionString();

        await using var connection = new NpgsqlConnection(adminConnectionString);
        await connection.OpenAsync();

        await using (var terminate = connection.CreateCommand())
        {
            terminate.CommandText =
                $"""
                 SELECT pg_terminate_backend(pid)
                 FROM pg_stat_activity
                 WHERE datname = '{databaseName}'
                   AND pid <> pg_backend_pid();
                 """;
            await terminate.ExecuteNonQueryAsync();
        }

        await using (var cmd = connection.CreateCommand())
        {
            cmd.CommandText = $"DROP DATABASE IF EXISTS \"{databaseName}\"";
            await cmd.ExecuteNonQueryAsync();
        }
    }

    private static string BuildConnectionString(string databaseName)
        => $"Host={TestDbHost};Port={TestDbPort};Database={databaseName};Username={TestDbUser};Password={TestDbPassword}";

    private static string BuildAdminConnectionString()
        => $"Host={TestDbHost};Port={TestDbPort};Database={TestDbAdminDatabase};Username={TestDbUser};Password={TestDbPassword}";
}

