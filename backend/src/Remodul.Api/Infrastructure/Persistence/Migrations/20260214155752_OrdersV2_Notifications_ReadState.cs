using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Remodul.Api.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class OrdersV2_Notifications_ReadState : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "orders_v2_notification_reads",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    HistoryEntryId = table.Column<Guid>(type: "uuid", nullable: false),
                    ReaderAccountId = table.Column<Guid>(type: "uuid", nullable: false),
                    ReadAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_orders_v2_notification_reads", x => x.Id);
                    table.ForeignKey(
                        name: "FK_orders_v2_notification_reads_iam_accounts_ReaderAccountId",
                        column: x => x.ReaderAccountId,
                        principalTable: "iam_accounts",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_orders_v2_notification_reads_orders_v2_history_HistoryEntry~",
                        column: x => x.HistoryEntryId,
                        principalTable: "orders_v2_history",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_orders_v2_notification_reads_HistoryEntryId_ReaderAccountId",
                table: "orders_v2_notification_reads",
                columns: new[] { "HistoryEntryId", "ReaderAccountId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_orders_v2_notification_reads_ReaderAccountId",
                table: "orders_v2_notification_reads",
                column: "ReaderAccountId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "orders_v2_notification_reads");
        }
    }
}
