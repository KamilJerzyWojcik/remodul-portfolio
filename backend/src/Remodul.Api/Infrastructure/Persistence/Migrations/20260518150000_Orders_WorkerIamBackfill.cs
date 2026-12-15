using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Remodul.Api.Infrastructure.Persistence.Migrations;

[DbContext(typeof(RemodulDbContext))]
[Migration("20260518150000_Orders_WorkerIamBackfill")]
public partial class Orders_WorkerIamBackfill : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.Sql(
            """
            WITH legacy_workers AS (
                SELECT DISTINCT ON (lower(trim(w."Email")))
                    w."ContractorAccountId",
                    w."FirstName",
                    w."LastName",
                    w."Phone",
                    lower(trim(w."Email")) AS "NormalizedEmail",
                    w."PasswordHash",
                    w."IsActive",
                    w."CreatedAt"
                FROM orders.workers w
                WHERE w."PasswordHash" IS NOT NULL
                  AND btrim(w."PasswordHash") <> ''
                  AND btrim(w."Email") <> ''
                ORDER BY lower(trim(w."Email")), w."CreatedAt"
            )
            INSERT INTO iam_accounts ("Id", "CompanyName", "Login", "PasswordHash", "Role", "AccountKind", "Status")
            SELECT
                CAST(md5('orders-worker:' || lw."NormalizedEmail") AS uuid),
                btrim(lw."FirstName" || ' ' || lw."LastName"),
                lw."NormalizedEmail",
                lw."PasswordHash",
                3,
                3,
                CASE WHEN lw."IsActive" THEN 1 ELSE 2 END
            FROM legacy_workers lw
            WHERE NOT EXISTS (
                SELECT 1
                FROM iam_accounts existing
                WHERE lower(existing."Login") = lw."NormalizedEmail"
            );
            """);

        migrationBuilder.Sql(
            """
            WITH legacy_workers AS (
                SELECT DISTINCT ON (lower(trim(w."Email")))
                    w."ContractorAccountId",
                    w."FirstName",
                    w."LastName",
                    w."Phone",
                    lower(trim(w."Email")) AS "NormalizedEmail",
                    w."PasswordHash",
                    w."IsActive",
                    w."CreatedAt"
                FROM orders.workers w
                WHERE w."PasswordHash" IS NOT NULL
                  AND btrim(w."PasswordHash") <> ''
                  AND btrim(w."Email") <> ''
                ORDER BY lower(trim(w."Email")), w."CreatedAt"
            )
            INSERT INTO orders.actor_profiles
                ("AccountId", "OrdersRole", "TenantAccountId", "FirstName", "LastName", "Phone", "Email", "IsActive", "CreatedAt")
            SELECT
                account."Id",
                'Pracownik',
                lw."ContractorAccountId",
                lw."FirstName",
                lw."LastName",
                lw."Phone",
                lw."NormalizedEmail",
                lw."IsActive",
                lw."CreatedAt"
            FROM legacy_workers lw
            JOIN iam_accounts account
              ON account."Id" = CAST(md5('orders-worker:' || lw."NormalizedEmail") AS uuid)
             AND lower(account."Login") = lw."NormalizedEmail"
            WHERE account."Role" = 3
              AND account."AccountKind" = 3
              AND NOT EXISTS (
                  SELECT 1
                  FROM orders.actor_profiles profile
                  WHERE profile."AccountId" = account."Id"
              );
            """);
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
    }
}
