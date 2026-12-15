using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Remodul.Api.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class Orders_AddCreatedBySpecialistAccountId : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_orders_ClientAccountId",
                schema: "orders",
                table: "orders");

            migrationBuilder.AddColumn<Guid>(
                name: "CreatedBySpecialistAccountId",
                schema: "orders",
                table: "orders",
                type: "uuid",
                nullable: true);

            migrationBuilder.Sql("""
                WITH order_created AS (
                    SELECT DISTINCT ON (h."OrderId")
                        h."OrderId",
                        COALESCE(
                            h."PayloadJson"::jsonb ->> 'specialistAccountId',
                            h."PayloadJson"::jsonb ->> 'SpecialistAccountId') AS "SpecialistAccountIdText"
                    FROM orders.history h
                    WHERE h."EventType" = 'OrderCreated'
                        AND h."PayloadJson" IS NOT NULL
                    ORDER BY h."OrderId", h."OccurredAt" DESC, h."Id" DESC
                ),
                normalized AS (
                    SELECT
                        "OrderId",
                        CASE
                            WHEN "SpecialistAccountIdText" ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                                THEN "SpecialistAccountIdText"::uuid
                            ELSE NULL
                        END AS "SpecialistAccountId"
                    FROM order_created
                )
                UPDATE orders.orders o
                SET "CreatedBySpecialistAccountId" = n."SpecialistAccountId"
                FROM normalized n
                WHERE o."Id" = n."OrderId"
                    AND o."CreatedBySpecialistAccountId" IS NULL
                    AND n."SpecialistAccountId" IS NOT NULL;
                """);

            migrationBuilder.CreateIndex(
                name: "IX_orders_orders_client_specialist_status_execution",
                schema: "orders",
                table: "orders",
                columns: new[] { "ClientAccountId", "CreatedBySpecialistAccountId", "BusinessStatus", "ExecutionDate" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_orders_orders_client_specialist_status_execution",
                schema: "orders",
                table: "orders");

            migrationBuilder.DropColumn(
                name: "CreatedBySpecialistAccountId",
                schema: "orders",
                table: "orders");

            migrationBuilder.CreateIndex(
                name: "IX_orders_ClientAccountId",
                schema: "orders",
                table: "orders",
                column: "ClientAccountId");
        }
    }
}
