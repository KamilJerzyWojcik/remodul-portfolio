using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Remodul.Api.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class Orders_RemoveNotificationsFlow : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "notification_reads",
                schema: "orders");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "notification_reads",
                schema: "orders",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    HistoryEntryId = table.Column<Guid>(type: "uuid", nullable: false),
                    ReadAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    ReaderAccountId = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_notification_reads", x => x.Id);
                    table.ForeignKey(
                        name: "FK_notification_reads_history_HistoryEntryId",
                        column: x => x.HistoryEntryId,
                        principalSchema: "orders",
                        principalTable: "history",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_notification_reads_iam_accounts_ReaderAccountId",
                        column: x => x.ReaderAccountId,
                        principalTable: "iam_accounts",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_notification_reads_HistoryEntryId_ReaderAccountId",
                schema: "orders",
                table: "notification_reads",
                columns: new[] { "HistoryEntryId", "ReaderAccountId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_notification_reads_ReaderAccountId",
                schema: "orders",
                table: "notification_reads",
                column: "ReaderAccountId");
        }
    }
}
