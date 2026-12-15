using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Remodul.Api.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class Orders_AddWarehouseDeliveryObjectDestination : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_orders_warehouse_delivery_objects_status",
                schema: "orders",
                table: "warehouse_delivery_objects");

            migrationBuilder.DropCheckConstraint(
                name: "CK_orders_warehouse_delivery_objects_tag",
                schema: "orders",
                table: "warehouse_delivery_objects");

            migrationBuilder.AddColumn<bool>(
                name: "TransportToWarehouse",
                schema: "orders",
                table: "warehouse_delivery_objects",
                type: "boolean",
                nullable: false,
                defaultValue: true);

            migrationBuilder.Sql("""
                WITH latest_disposal AS (
                    SELECT DISTINCT ON (h."OrderId")
                        h."Id" AS "HistoryId",
                        h."OrderId",
                        h."OccurredAt",
                        h."PayloadJson"::jsonb AS "Payload"
                    FROM orders.history h
                    WHERE h."EventType" = 'CoordinatorDisposalObjectsUpdated'
                        AND h."PayloadJson" IS NOT NULL
                    ORDER BY h."OrderId", h."OccurredAt" DESC, h."Id" DESC
                ),
                payload_items AS (
                    SELECT
                        latest."HistoryId",
                        latest."OrderId",
                        latest."OccurredAt",
                        item.value AS "Item",
                        item.ordinality::integer AS "ItemOrdinality"
                    FROM latest_disposal latest
                    CROSS JOIN LATERAL jsonb_array_elements(
                        COALESCE(
                            latest."Payload" -> 'disposalObjects',
                            latest."Payload" -> 'DisposalObjects',
                            '[]'::jsonb)) WITH ORDINALITY AS item(value, ordinality)
                ),
                normalized AS (
                    SELECT
                        "HistoryId",
                        "OrderId",
                        "OccurredAt",
                        "ItemOrdinality",
                        NULLIF(btrim(COALESCE("Item" ->> 'Name', "Item" ->> 'name')), '') AS "BaseName",
                        COALESCE(NULLIF("Item" ->> 'Quantity', ''), NULLIF("Item" ->> 'quantity', '')) AS "QuantityText"
                    FROM payload_items
                ),
                expanded AS (
                    SELECT
                        n."HistoryId",
                        n."OrderId",
                        n."OccurredAt",
                        n."ItemOrdinality",
                        n."BaseName",
                        q."Quantity",
                        series."SeriesIndex"
                    FROM normalized n
                    CROSS JOIN LATERAL (
                        SELECT CASE
                            WHEN n."QuantityText" ~ '^[0-9]+$'
                                THEN LEAST(GREATEST(n."QuantityText"::integer, 1), 50)
                            ELSE 1
                        END AS "Quantity"
                    ) q
                    CROSS JOIN LATERAL generate_series(1, q."Quantity") AS series("SeriesIndex")
                    WHERE n."BaseName" IS NOT NULL
                ),
                named AS (
                    SELECT
                        e."HistoryId",
                        e."OrderId",
                        e."OccurredAt",
                        e."ItemOrdinality",
                        e."SeriesIndex",
                        LEFT(
                            CASE
                                WHEN e."Quantity" = 1 THEN e."BaseName"
                                ELSE e."BaseName" || ' ' || e."SeriesIndex"::text || '/' || e."Quantity"::text
                            END,
                            300) AS "Name"
                    FROM expanded e
                ),
                existing_max AS (
                    SELECT
                        "OrderId",
                        COALESCE(MAX("Sequence"), -1) AS "MaxSequence"
                    FROM orders.warehouse_delivery_objects
                    GROUP BY "OrderId"
                ),
                generated AS (
                    SELECT
                        (
                            substr(md5(n."OrderId"::text || ':' || n."HistoryId"::text || ':' || n."ItemOrdinality"::text || ':' || n."SeriesIndex"::text), 1, 8)
                            || '-' || substr(md5(n."OrderId"::text || ':' || n."HistoryId"::text || ':' || n."ItemOrdinality"::text || ':' || n."SeriesIndex"::text), 9, 4)
                            || '-' || substr(md5(n."OrderId"::text || ':' || n."HistoryId"::text || ':' || n."ItemOrdinality"::text || ':' || n."SeriesIndex"::text), 13, 4)
                            || '-' || substr(md5(n."OrderId"::text || ':' || n."HistoryId"::text || ':' || n."ItemOrdinality"::text || ':' || n."SeriesIndex"::text), 17, 4)
                            || '-' || substr(md5(n."OrderId"::text || ':' || n."HistoryId"::text || ':' || n."ItemOrdinality"::text || ':' || n."SeriesIndex"::text), 21, 12)
                        )::uuid AS "Id",
                        n."OrderId",
                        o."ContractorAccountId",
                        n."Name",
                        (
                            COALESCE(m."MaxSequence", -1)
                            + ROW_NUMBER() OVER (PARTITION BY n."OrderId" ORDER BY n."ItemOrdinality", n."SeriesIndex")
                        )::integer AS "Sequence",
                        n."OccurredAt"
                    FROM named n
                    JOIN orders.orders o ON o."Id" = n."OrderId"
                    LEFT JOIN existing_max m ON m."OrderId" = n."OrderId"
                )
                INSERT INTO orders.warehouse_delivery_objects (
                    "Id",
                    "OrderId",
                    "ContractorAccountId",
                    "Name",
                    "Tag",
                    "Status",
                    "TransportToWarehouse",
                    "Sequence",
                    "CreatedAt",
                    "UpdatedAt",
                    "CreatedByRole")
                SELECT
                    g."Id",
                    g."OrderId",
                    g."ContractorAccountId",
                    g."Name",
                    'Utylizacja',
                    'Do utylizacji',
                    FALSE,
                    g."Sequence",
                    g."OccurredAt",
                    NULL,
                    'coordinator'
                FROM generated g
                WHERE NOT EXISTS (
                    SELECT 1
                    FROM orders.warehouse_delivery_objects existing
                    WHERE existing."OrderId" = g."OrderId"
                        AND existing."TransportToWarehouse" = FALSE
                        AND existing."Name" = g."Name");
                """);

            migrationBuilder.AddCheckConstraint(
                name: "CK_orders_warehouse_delivery_objects_status",
                schema: "orders",
                table: "warehouse_delivery_objects",
                sql: "(\"TransportToWarehouse\" AND \"Status\" = 'Do wysyłki (magazyn klienta)') OR (NOT \"TransportToWarehouse\" AND \"Status\" = 'Do utylizacji')");

            migrationBuilder.AddCheckConstraint(
                name: "CK_orders_warehouse_delivery_objects_tag",
                schema: "orders",
                table: "warehouse_delivery_objects",
                sql: "(\"TransportToWarehouse\" AND \"Tag\" = 'Magazyn klienta') OR (NOT \"TransportToWarehouse\" AND \"Tag\" = 'Utylizacja')");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_orders_warehouse_delivery_objects_status",
                schema: "orders",
                table: "warehouse_delivery_objects");

            migrationBuilder.DropCheckConstraint(
                name: "CK_orders_warehouse_delivery_objects_tag",
                schema: "orders",
                table: "warehouse_delivery_objects");

            migrationBuilder.Sql("""
                DELETE FROM orders.warehouse_delivery_objects
                WHERE "TransportToWarehouse" = FALSE;
                """);

            migrationBuilder.DropColumn(
                name: "TransportToWarehouse",
                schema: "orders",
                table: "warehouse_delivery_objects");

            migrationBuilder.AddCheckConstraint(
                name: "CK_orders_warehouse_delivery_objects_status",
                schema: "orders",
                table: "warehouse_delivery_objects",
                sql: "\"Status\" = 'Do wysyłki (magazyn klienta)'");

            migrationBuilder.AddCheckConstraint(
                name: "CK_orders_warehouse_delivery_objects_tag",
                schema: "orders",
                table: "warehouse_delivery_objects",
                sql: "\"Tag\" = 'Magazyn klienta'");
        }
    }
}
