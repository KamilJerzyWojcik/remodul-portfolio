using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Remodul.Api.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class Collaboration_Contracts : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "collaboration_contracts",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    PartnershipId = table.Column<Guid>(type: "uuid", nullable: false),
                    Status = table.Column<int>(type: "integer", nullable: false),
                    TemplateDayOfWeek = table.Column<int>(type: "integer", nullable: false),
                    ArrivalFrom = table.Column<TimeOnly>(type: "time without time zone", nullable: false),
                    ArrivalTo = table.Column<TimeOnly>(type: "time without time zone", nullable: false),
                    LeadTimeDays = table.Column<int>(type: "integer", nullable: false),
                    CancellationFreeDays = table.Column<int>(type: "integer", nullable: false),
                    DeviationsRequireJustification = table.Column<bool>(type: "boolean", nullable: false),
                    PendingAcceptanceByRole = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_collaboration_contracts", x => x.Id);
                    table.ForeignKey(
                        name: "FK_collaboration_contracts_collaboration_partnerships_Partners~",
                        column: x => x.PartnershipId,
                        principalTable: "collaboration_partnerships",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "collaboration_dashboard_events",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    AccountId = table.Column<Guid>(type: "uuid", nullable: false),
                    OccurredAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    EventType = table.Column<int>(type: "integer", nullable: false),
                    PayloadJson = table.Column<string>(type: "text", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_collaboration_dashboard_events", x => x.Id);
                    table.ForeignKey(
                        name: "FK_collaboration_dashboard_events_iam_accounts_AccountId",
                        column: x => x.AccountId,
                        principalTable: "iam_accounts",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "collaboration_contract_history",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    ContractId = table.Column<Guid>(type: "uuid", nullable: false),
                    OccurredAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    EntryType = table.Column<int>(type: "integer", nullable: false),
                    ActorRole = table.Column<int>(type: "integer", nullable: false),
                    Field = table.Column<int>(type: "integer", nullable: true),
                    OldValue = table.Column<string>(type: "text", nullable: true),
                    NewValue = table.Column<string>(type: "text", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_collaboration_contract_history", x => x.Id);
                    table.ForeignKey(
                        name: "FK_collaboration_contract_history_collaboration_contracts_Cont~",
                        column: x => x.ContractId,
                        principalTable: "collaboration_contracts",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_collaboration_contract_history_ContractId_OccurredAt",
                table: "collaboration_contract_history",
                columns: new[] { "ContractId", "OccurredAt" });

            migrationBuilder.CreateIndex(
                name: "IX_collaboration_contracts_PartnershipId",
                table: "collaboration_contracts",
                column: "PartnershipId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_collaboration_dashboard_events_AccountId_OccurredAt",
                table: "collaboration_dashboard_events",
                columns: new[] { "AccountId", "OccurredAt" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "collaboration_contract_history");

            migrationBuilder.DropTable(
                name: "collaboration_dashboard_events");

            migrationBuilder.DropTable(
                name: "collaboration_contracts");
        }
    }
}
