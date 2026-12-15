using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Remodul.Api.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class Orders_OrderOwnedLocation : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "Location",
                schema: "orders",
                table: "orders",
                type: "character varying(300)",
                maxLength: 300,
                nullable: true);

            migrationBuilder.Sql(
                """
                UPDATE orders.orders AS o
                SET "Location" = source.location
                FROM (
                    SELECT DISTINCT ON ("OrderId")
                        "OrderId",
                        NULLIF(trim(("PayloadJson"::jsonb ->> 'location')), '') AS location
                    FROM orders.history
                    WHERE "EventType" = 'OrderCreated'
                    ORDER BY "OrderId", "OccurredAt" DESC, "Id" DESC
                ) AS source
                WHERE source."OrderId" = o."Id"
                  AND source.location IS NOT NULL;
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "Location",
                schema: "orders",
                table: "orders");
        }
    }
}
