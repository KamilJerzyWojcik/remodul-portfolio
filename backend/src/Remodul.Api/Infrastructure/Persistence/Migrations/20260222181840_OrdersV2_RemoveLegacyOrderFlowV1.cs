using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Remodul.Api.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class OrdersV2_RemoveLegacyOrderFlowV1 : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "collaboration_order_history");

            migrationBuilder.DropTable(
                name: "collaboration_orders");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "collaboration_orders",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    ActiveProposalByRole = table.Column<int>(type: "integer", nullable: true),
                    ActiveProposalCreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    ActiveProposalDate = table.Column<DateOnly>(type: "date", nullable: true),
                    ActiveProposalJustification = table.Column<string>(type: "text", nullable: true),
                    AssignedForemanId = table.Column<Guid>(type: "uuid", nullable: true),
                    BuildingId = table.Column<Guid>(type: "uuid", nullable: false),
                    BuildingSnapshotJson = table.Column<string>(type: "text", nullable: true),
                    CancellationPenaltyApplied = table.Column<bool>(type: "boolean", nullable: false),
                    CancelledAt = table.Column<DateOnly>(type: "date", nullable: true),
                    ContractSnapshotJson = table.Column<string>(type: "text", nullable: true),
                    DeviationJustification = table.Column<string>(type: "text", nullable: true),
                    DeviationRequested = table.Column<bool>(type: "boolean", nullable: false),
                    OrderNumber = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    PartnershipId = table.Column<Guid>(type: "uuid", nullable: false),
                    RejectionReason = table.Column<string>(type: "text", nullable: true),
                    ScheduledDate = table.Column<DateOnly>(type: "date", nullable: false),
                    SentDate = table.Column<DateOnly>(type: "date", nullable: true),
                    Status = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_collaboration_orders", x => x.Id);
                    table.ForeignKey(
                        name: "FK_collaboration_orders_collaboration_partnerships_Partnership~",
                        column: x => x.PartnershipId,
                        principalTable: "collaboration_partnerships",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_collaboration_orders_directories_buildings_BuildingId",
                        column: x => x.BuildingId,
                        principalTable: "directories_buildings",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_collaboration_orders_directories_foremen_AssignedForemanId",
                        column: x => x.AssignedForemanId,
                        principalTable: "directories_foremen",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "collaboration_order_history",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    ActorRole = table.Column<int>(type: "integer", nullable: false),
                    EntryType = table.Column<int>(type: "integer", nullable: false),
                    Field = table.Column<string>(type: "text", nullable: true),
                    Justification = table.Column<string>(type: "text", nullable: true),
                    NewValue = table.Column<string>(type: "text", nullable: true),
                    OccurredAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    OldValue = table.Column<string>(type: "text", nullable: true),
                    OrderId = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_collaboration_order_history", x => x.Id);
                    table.ForeignKey(
                        name: "FK_collaboration_order_history_collaboration_orders_OrderId",
                        column: x => x.OrderId,
                        principalTable: "collaboration_orders",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_collaboration_order_history_OrderId_OccurredAt",
                table: "collaboration_order_history",
                columns: new[] { "OrderId", "OccurredAt" });

            migrationBuilder.CreateIndex(
                name: "IX_collaboration_orders_AssignedForemanId",
                table: "collaboration_orders",
                column: "AssignedForemanId");

            migrationBuilder.CreateIndex(
                name: "IX_collaboration_orders_BuildingId",
                table: "collaboration_orders",
                column: "BuildingId");

            migrationBuilder.CreateIndex(
                name: "IX_collaboration_orders_OrderNumber",
                table: "collaboration_orders",
                column: "OrderNumber",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_collaboration_orders_PartnershipId_ScheduledDate",
                table: "collaboration_orders",
                columns: new[] { "PartnershipId", "ScheduledDate" });
        }
    }
}
