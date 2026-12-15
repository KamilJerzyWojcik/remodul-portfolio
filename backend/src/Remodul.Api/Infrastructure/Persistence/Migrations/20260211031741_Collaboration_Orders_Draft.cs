using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Remodul.Api.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class Collaboration_Orders_Draft : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "collaboration_orders",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    OrderNumber = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    PartnershipId = table.Column<Guid>(type: "uuid", nullable: false),
                    BuildingId = table.Column<Guid>(type: "uuid", nullable: false),
                    ScheduledDate = table.Column<DateOnly>(type: "date", nullable: false),
                    Status = table.Column<int>(type: "integer", nullable: false),
                    DeviationRequested = table.Column<bool>(type: "boolean", nullable: false),
                    DeviationJustification = table.Column<string>(type: "text", nullable: true),
                    SentDate = table.Column<DateOnly>(type: "date", nullable: true),
                    ContractSnapshotJson = table.Column<string>(type: "text", nullable: true),
                    BuildingSnapshotJson = table.Column<string>(type: "text", nullable: true),
                    AssignedForemanId = table.Column<Guid>(type: "uuid", nullable: true),
                    RejectionReason = table.Column<string>(type: "text", nullable: true),
                    CancellationPenaltyApplied = table.Column<bool>(type: "boolean", nullable: false),
                    CancelledAt = table.Column<DateOnly>(type: "date", nullable: true)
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

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "collaboration_orders");
        }
    }
}
