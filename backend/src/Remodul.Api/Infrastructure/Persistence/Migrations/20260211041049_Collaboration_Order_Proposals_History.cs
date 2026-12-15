using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Remodul.Api.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class Collaboration_Order_Proposals_History : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "ActiveProposalByRole",
                table: "collaboration_orders",
                type: "integer",
                nullable: true);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "ActiveProposalCreatedAt",
                table: "collaboration_orders",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<DateOnly>(
                name: "ActiveProposalDate",
                table: "collaboration_orders",
                type: "date",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ActiveProposalJustification",
                table: "collaboration_orders",
                type: "text",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "collaboration_order_history",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    OrderId = table.Column<Guid>(type: "uuid", nullable: false),
                    OccurredAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    EntryType = table.Column<int>(type: "integer", nullable: false),
                    ActorRole = table.Column<int>(type: "integer", nullable: false),
                    Field = table.Column<string>(type: "text", nullable: true),
                    OldValue = table.Column<string>(type: "text", nullable: true),
                    NewValue = table.Column<string>(type: "text", nullable: true),
                    Justification = table.Column<string>(type: "text", nullable: true)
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
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "collaboration_order_history");

            migrationBuilder.DropColumn(
                name: "ActiveProposalByRole",
                table: "collaboration_orders");

            migrationBuilder.DropColumn(
                name: "ActiveProposalCreatedAt",
                table: "collaboration_orders");

            migrationBuilder.DropColumn(
                name: "ActiveProposalDate",
                table: "collaboration_orders");

            migrationBuilder.DropColumn(
                name: "ActiveProposalJustification",
                table: "collaboration_orders");
        }
    }
}
