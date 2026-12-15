using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Remodul.Api.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class _20260212141000_Collaboration_Contract_Draft_Lifecycle : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<TimeOnly>(
                name: "DraftArrivalFrom",
                table: "collaboration_contracts",
                type: "time without time zone",
                nullable: true);

            migrationBuilder.AddColumn<TimeOnly>(
                name: "DraftArrivalTo",
                table: "collaboration_contracts",
                type: "time without time zone",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "DraftLeadTimeDays",
                table: "collaboration_contracts",
                type: "integer",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "DraftOwnerRole",
                table: "collaboration_contracts",
                type: "integer",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "DraftTemplateDayOfWeek",
                table: "collaboration_contracts",
                type: "integer",
                nullable: true);

            migrationBuilder.Sql(
                """
                UPDATE collaboration_contracts
                SET "Status" = CASE
                    WHEN "Status" = 1 THEN 2
                    WHEN "Status" = 2 THEN 3
                    WHEN "Status" = 3 THEN 4
                    ELSE "Status"
                END;
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(
                """
                UPDATE collaboration_contracts
                SET "Status" = CASE
                    WHEN "Status" = 2 THEN 1
                    WHEN "Status" = 3 THEN 2
                    WHEN "Status" = 4 THEN 3
                    ELSE "Status"
                END;
                """);

            migrationBuilder.DropColumn(
                name: "DraftArrivalFrom",
                table: "collaboration_contracts");

            migrationBuilder.DropColumn(
                name: "DraftArrivalTo",
                table: "collaboration_contracts");

            migrationBuilder.DropColumn(
                name: "DraftLeadTimeDays",
                table: "collaboration_contracts");

            migrationBuilder.DropColumn(
                name: "DraftOwnerRole",
                table: "collaboration_contracts");

            migrationBuilder.DropColumn(
                name: "DraftTemplateDayOfWeek",
                table: "collaboration_contracts");
        }
    }
}
