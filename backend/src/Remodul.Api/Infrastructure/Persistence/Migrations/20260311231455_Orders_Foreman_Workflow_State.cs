using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Remodul.Api.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class Orders_Foreman_Workflow_State : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "foreman_workflow_states",
                schema: "orders",
                columns: table => new
                {
                    OrderId = table.Column<Guid>(type: "uuid", nullable: false),
                    Version = table.Column<long>(type: "bigint", nullable: false),
                    CurrentStep = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    BeforeStatus = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    DuringStatus = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    AfterStatus = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    BeforeApprovalState = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    BeforeSubmittedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    BeforeApprovedByRole = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: true),
                    BeforeApprovedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    UpdatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_foreman_workflow_states", x => x.OrderId);
                    table.CheckConstraint("CK_orders_foreman_workflow_states_after_status", "\"AfterStatus\" IN ('not_started', 'in_progress', 'submitted', 'confirmed')");
                    table.CheckConstraint("CK_orders_foreman_workflow_states_before_approval_state", "\"BeforeApprovalState\" IN ('not_requested', 'pending', 'approved', 'rejected')");
                    table.CheckConstraint("CK_orders_foreman_workflow_states_before_status", "\"BeforeStatus\" IN ('not_started', 'in_progress', 'submitted', 'confirmed')");
                    table.CheckConstraint("CK_orders_foreman_workflow_states_current_step", "\"CurrentStep\" IN ('before', 'during', 'after', 'done')");
                    table.CheckConstraint("CK_orders_foreman_workflow_states_during_status", "\"DuringStatus\" IN ('not_started', 'in_progress', 'submitted', 'confirmed')");
                    table.ForeignKey(
                        name: "FK_foreman_workflow_states_orders_OrderId",
                        column: x => x.OrderId,
                        principalSchema: "orders",
                        principalTable: "orders",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "foreman_workflow_states",
                schema: "orders");
        }
    }
}
