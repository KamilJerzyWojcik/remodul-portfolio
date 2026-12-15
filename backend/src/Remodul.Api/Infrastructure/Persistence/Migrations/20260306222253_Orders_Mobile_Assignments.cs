using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Remodul.Api.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class Orders_Mobile_Assignments : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "mobile_assignments",
                schema: "orders",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    OrderId = table.Column<Guid>(type: "uuid", nullable: false),
                    ContractorAccountId = table.Column<Guid>(type: "uuid", nullable: false),
                    AssignmentType = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    SubcontractorId = table.Column<Guid>(type: "uuid", nullable: true),
                    WorkerId = table.Column<Guid>(type: "uuid", nullable: true),
                    AssignedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_mobile_assignments", x => x.Id);
                    table.CheckConstraint("CK_orders_mobile_assignments_assignment_type", "\"AssignmentType\" IN ('Subcontractor', 'Worker')");
                    table.CheckConstraint("CK_orders_mobile_assignments_target", "(\"AssignmentType\" = 'Subcontractor' AND \"SubcontractorId\" IS NOT NULL AND \"WorkerId\" IS NULL) OR (\"AssignmentType\" = 'Worker' AND \"WorkerId\" IS NOT NULL AND \"SubcontractorId\" IS NULL)");
                    table.ForeignKey(
                        name: "FK_mobile_assignments_orders_OrderId_ContractorAccountId",
                        columns: x => new { x.OrderId, x.ContractorAccountId },
                        principalSchema: "orders",
                        principalTable: "orders",
                        principalColumns: new[] { "Id", "ContractorAccountId" },
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_mobile_assignments_subcontractors_SubcontractorId_Contracto~",
                        columns: x => new { x.SubcontractorId, x.ContractorAccountId },
                        principalSchema: "orders",
                        principalTable: "subcontractors",
                        principalColumns: new[] { "Id", "ContractorAccountId" },
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_mobile_assignments_workers_WorkerId",
                        column: x => x.WorkerId,
                        principalSchema: "orders",
                        principalTable: "workers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_mobile_assignments_OrderId_ContractorAccountId",
                schema: "orders",
                table: "mobile_assignments",
                columns: new[] { "OrderId", "ContractorAccountId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_mobile_assignments_SubcontractorId_ContractorAccountId",
                schema: "orders",
                table: "mobile_assignments",
                columns: new[] { "SubcontractorId", "ContractorAccountId" });

            migrationBuilder.CreateIndex(
                name: "IX_mobile_assignments_WorkerId",
                schema: "orders",
                table: "mobile_assignments",
                column: "WorkerId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "mobile_assignments",
                schema: "orders");
        }
    }
}
