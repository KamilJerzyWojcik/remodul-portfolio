using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Remodul.Api.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class Orders_AddWarehousemanContacts : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_orders_actor_profiles_orders_role",
                schema: "orders",
                table: "actor_profiles");

            migrationBuilder.CreateTable(
                name: "warehouseman_contacts",
                schema: "orders",
                columns: table => new
                {
                    AccountId = table.Column<Guid>(type: "uuid", nullable: false),
                    TenantAccountId = table.Column<Guid>(type: "uuid", nullable: false),
                    FirstName = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    LastName = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    Phone = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    Email = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    IsActive = table.Column<bool>(type: "boolean", nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    UpdatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_warehouseman_contacts", x => x.AccountId);
                    table.ForeignKey(
                        name: "FK_warehouseman_contacts_iam_accounts_AccountId",
                        column: x => x.AccountId,
                        principalTable: "iam_accounts",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_warehouseman_contacts_iam_accounts_TenantAccountId",
                        column: x => x.TenantAccountId,
                        principalTable: "iam_accounts",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.AddCheckConstraint(
                name: "CK_orders_actor_profiles_orders_role",
                schema: "orders",
                table: "actor_profiles",
                sql: "\"OrdersRole\" IN ('Klient', 'Specjalista', 'Partner', 'Magazynier', 'Wykonawca', 'Koordynator', 'Podwykonawca', 'Pracownik')");

            migrationBuilder.CreateIndex(
                name: "IX_warehouseman_contacts_TenantAccountId_Email",
                schema: "orders",
                table: "warehouseman_contacts",
                columns: new[] { "TenantAccountId", "Email" },
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "warehouseman_contacts",
                schema: "orders");

            migrationBuilder.DropCheckConstraint(
                name: "CK_orders_actor_profiles_orders_role",
                schema: "orders",
                table: "actor_profiles");

            migrationBuilder.AddCheckConstraint(
                name: "CK_orders_actor_profiles_orders_role",
                schema: "orders",
                table: "actor_profiles",
                sql: "\"OrdersRole\" IN ('Klient', 'Specjalista', 'Partner', 'Wykonawca', 'Koordynator', 'Podwykonawca', 'Pracownik')");
        }
    }
}
