using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Remodul.Api.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class Orders_PartnerAsIamOnly : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_orders_active_partners_PartnerId",
                schema: "orders",
                table: "orders");

            // 1) Ensure every legacy partner has a login-enabled IAM account.
            migrationBuilder.Sql(
                """
                INSERT INTO iam_accounts ("Id", "CompanyName", "Login", "PasswordHash", "Role", "Status")
                SELECT
                    p."Id",
                    trim(concat(p."FirstName", ' ', p."LastName")),
                    lower(p."Email"),
                    p."PasswordHash",
                    2,
                    CASE WHEN p."IsActive" THEN 1 ELSE 2 END
                FROM orders.partners p
                LEFT JOIN iam_accounts by_login ON lower(by_login."Login") = lower(p."Email")
                LEFT JOIN iam_accounts by_id ON by_id."Id" = p."Id"
                WHERE by_login."Id" IS NULL
                  AND by_id."Id" IS NULL;
                """);

            // 2) Keep/align Orders role profile for partner accounts.
            migrationBuilder.Sql(
                """
                UPDATE orders.actor_profiles ap
                SET
                    "OrdersRole" = 'Partner',
                    "TenantAccountId" = p."ClientAccountId",
                    "IsActive" = p."IsActive"
                FROM orders.partners p
                JOIN iam_accounts a ON lower(a."Login") = lower(p."Email")
                WHERE ap."AccountId" = a."Id";
                """);

            migrationBuilder.Sql(
                """
                INSERT INTO orders.actor_profiles ("AccountId", "OrdersRole", "TenantAccountId", "IsActive", "CreatedAt")
                SELECT
                    a."Id",
                    'Partner',
                    p."ClientAccountId",
                    p."IsActive",
                    p."CreatedAt"
                FROM orders.partners p
                JOIN iam_accounts a ON lower(a."Login") = lower(p."Email")
                LEFT JOIN orders.actor_profiles ap ON ap."AccountId" = a."Id"
                WHERE ap."AccountId" IS NULL;
                """);

            // 3) Repoint existing orders to IAM account ids.
            migrationBuilder.Sql(
                """
                UPDATE orders.orders o
                SET "PartnerId" = a."Id"
                FROM orders.partners p
                JOIN iam_accounts a ON lower(a."Login") = lower(p."Email")
                WHERE o."PartnerId" = p."Id";
                """);

            // 4) Guard: fail migration explicitly if unresolved partner references remain.
            migrationBuilder.Sql(
                """
                DO $$
                BEGIN
                    IF EXISTS (
                        SELECT 1
                        FROM orders.orders o
                        LEFT JOIN iam_accounts a ON a."Id" = o."PartnerId"
                        WHERE a."Id" IS NULL
                    ) THEN
                        RAISE EXCEPTION 'Migration Orders_PartnerAsIamOnly: unresolved PartnerId references in orders.orders';
                    END IF;
                END $$;
                """);

            migrationBuilder.DropTable(
                name: "active_partners",
                schema: "orders");

            migrationBuilder.DropTable(
                name: "partners",
                schema: "orders");

            migrationBuilder.AddForeignKey(
                name: "FK_orders_iam_accounts_PartnerId",
                schema: "orders",
                table: "orders",
                column: "PartnerId",
                principalTable: "iam_accounts",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_orders_iam_accounts_PartnerId",
                schema: "orders",
                table: "orders");

            migrationBuilder.CreateTable(
                name: "partners",
                schema: "orders",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    ClientAccountId = table.Column<Guid>(type: "uuid", nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    Email = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    FirstName = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    IsActive = table.Column<bool>(type: "boolean", nullable: false),
                    LastName = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    PasswordHash = table.Column<string>(type: "text", nullable: false),
                    Phone = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_partners", x => x.Id);
                    table.ForeignKey(
                        name: "FK_partners_iam_accounts_ClientAccountId",
                        column: x => x.ClientAccountId,
                        principalTable: "iam_accounts",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "active_partners",
                schema: "orders",
                columns: table => new
                {
                    PartnerId = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_active_partners", x => x.PartnerId);
                    table.ForeignKey(
                        name: "FK_active_partners_partners_PartnerId",
                        column: x => x.PartnerId,
                        principalSchema: "orders",
                        principalTable: "partners",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_partners_ClientAccountId_Email",
                schema: "orders",
                table: "partners",
                columns: new[] { "ClientAccountId", "Email" },
                unique: true);

            migrationBuilder.AddForeignKey(
                name: "FK_orders_active_partners_PartnerId",
                schema: "orders",
                table: "orders",
                column: "PartnerId",
                principalSchema: "orders",
                principalTable: "active_partners",
                principalColumn: "PartnerId",
                onDelete: ReferentialAction.Restrict);
        }
    }
}
