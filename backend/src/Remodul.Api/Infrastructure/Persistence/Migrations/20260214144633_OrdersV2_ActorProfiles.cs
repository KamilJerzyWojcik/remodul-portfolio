using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Remodul.Api.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class OrdersV2_ActorProfiles : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "orders_v2_actor_profiles",
                columns: table => new
                {
                    AccountId = table.Column<Guid>(type: "uuid", nullable: false),
                    OrdersRole = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    TenantAccountId = table.Column<Guid>(type: "uuid", nullable: false),
                    IsActive = table.Column<bool>(type: "boolean", nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_orders_v2_actor_profiles", x => x.AccountId);
                    table.CheckConstraint("CK_orders_v2_actor_profiles_orders_role", "\"OrdersRole\" IN ('Klient', 'Specjalista', 'Partner', 'Wykonawca', 'Koordynator', 'Podwykonawca', 'Pracownik')");
                    table.ForeignKey(
                        name: "FK_orders_v2_actor_profiles_iam_accounts_AccountId",
                        column: x => x.AccountId,
                        principalTable: "iam_accounts",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_orders_v2_actor_profiles_iam_accounts_TenantAccountId",
                        column: x => x.TenantAccountId,
                        principalTable: "iam_accounts",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_orders_v2_actor_profiles_TenantAccountId",
                table: "orders_v2_actor_profiles",
                column: "TenantAccountId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "orders_v2_actor_profiles");
        }
    }
}
