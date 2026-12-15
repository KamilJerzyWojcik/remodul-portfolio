using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Remodul.Api.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class Orders_ForemanMutationLog : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "foreman_mutation_log",
                schema: "orders",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    OrderId = table.Column<Guid>(type: "uuid", nullable: false),
                    EventType = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    MutationId = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    HistoryEntryId = table.Column<Guid>(type: "uuid", nullable: false),
                    OccurredAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_foreman_mutation_log", x => x.Id);
                    table.ForeignKey(
                        name: "FK_foreman_mutation_log_history_HistoryEntryId",
                        column: x => x.HistoryEntryId,
                        principalSchema: "orders",
                        principalTable: "history",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_foreman_mutation_log_orders_OrderId",
                        column: x => x.OrderId,
                        principalSchema: "orders",
                        principalTable: "orders",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.Sql(
                """
                INSERT INTO orders.foreman_mutation_log ("Id", "OrderId", "EventType", "MutationId", "HistoryEntryId", "OccurredAt")
                SELECT canonical."Id", canonical."OrderId", canonical."EventType", canonical."MutationId", canonical."Id", canonical."OccurredAt"
                FROM (
                    SELECT DISTINCT ON ("OrderId", "EventType", "MutationId")
                        "Id",
                        "OrderId",
                        "EventType",
                        "MutationId",
                        "OccurredAt"
                    FROM orders.history
                    WHERE "EventType" LIKE 'Foreman%'
                      AND "MutationId" IS NOT NULL
                      AND btrim("MutationId") <> ''
                    ORDER BY "OrderId", "EventType", "MutationId", "OccurredAt", "Id"
                ) AS canonical;
                """);

            migrationBuilder.CreateIndex(
                name: "IX_foreman_mutation_log_HistoryEntryId",
                schema: "orders",
                table: "foreman_mutation_log",
                column: "HistoryEntryId");

            migrationBuilder.CreateIndex(
                name: "IX_foreman_mutation_log_OrderId_EventType_MutationId",
                schema: "orders",
                table: "foreman_mutation_log",
                columns: new[] { "OrderId", "EventType", "MutationId" },
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "foreman_mutation_log",
                schema: "orders");
        }
    }
}
