using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Remodul.Api.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class OrdersV2_Subcontractors_IamAccountLink : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "AccountId",
                table: "orders_v2_subcontractors",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_orders_v2_subcontractors_AccountId",
                table: "orders_v2_subcontractors",
                column: "AccountId",
                unique: true,
                filter: "\"AccountId\" IS NOT NULL");

            migrationBuilder.AddForeignKey(
                name: "FK_orders_v2_subcontractors_iam_accounts_AccountId",
                table: "orders_v2_subcontractors",
                column: "AccountId",
                principalTable: "iam_accounts",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_orders_v2_subcontractors_iam_accounts_AccountId",
                table: "orders_v2_subcontractors");

            migrationBuilder.DropIndex(
                name: "IX_orders_v2_subcontractors_AccountId",
                table: "orders_v2_subcontractors");

            migrationBuilder.DropColumn(
                name: "AccountId",
                table: "orders_v2_subcontractors");
        }
    }
}
