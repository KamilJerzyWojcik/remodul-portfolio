using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Remodul.Api.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class Orders_ForemanHistoryMetadata : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "MediaId",
                schema: "orders",
                table: "history",
                type: "character varying(100)",
                maxLength: 100,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "MutationId",
                schema: "orders",
                table: "history",
                type: "character varying(100)",
                maxLength: 100,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ObjectId",
                schema: "orders",
                table: "history",
                type: "character varying(100)",
                maxLength: 100,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "RequestId",
                schema: "orders",
                table: "history",
                type: "character varying(100)",
                maxLength: 100,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "SyncRefId",
                schema: "orders",
                table: "history",
                type: "character varying(100)",
                maxLength: 100,
                nullable: true);

            migrationBuilder.Sql(
                """
                CREATE OR REPLACE FUNCTION pg_temp.remodul_try_parse_jsonb(payload text)
                RETURNS jsonb
                LANGUAGE plpgsql
                AS $$
                BEGIN
                    RETURN payload::jsonb;
                EXCEPTION WHEN others THEN
                    RETURN NULL;
                END
                $$;

                UPDATE orders.history
                SET
                    "MutationId" = left(nullif(btrim(parsed.payload ->> 'mutationId'), ''), 100),
                    "MediaId" = left(nullif(btrim(parsed.payload ->> 'mediaId'), ''), 100),
                    "RequestId" = left(nullif(btrim(parsed.payload ->> 'requestId'), ''), 100),
                    "SyncRefId" = left(nullif(btrim(parsed.payload ->> 'syncRefId'), ''), 100),
                    "ObjectId" = left(nullif(btrim(COALESCE(parsed.payload ->> 'objectId', parsed.payload ->> 'duringObjectId')), ''), 100)
                FROM (
                    SELECT "Id", pg_temp.remodul_try_parse_jsonb("PayloadJson") AS payload
                    FROM orders.history
                    WHERE "PayloadJson" IS NOT NULL
                      AND btrim("PayloadJson") LIKE '{%'
                      AND "EventType" LIKE 'Foreman%'
                ) AS parsed
                WHERE orders.history."Id" = parsed."Id"
                  AND parsed.payload IS NOT NULL;
                """);

            migrationBuilder.CreateIndex(
                name: "IX_history_OrderId_EventType_MediaId_OccurredAt",
                schema: "orders",
                table: "history",
                columns: new[] { "OrderId", "EventType", "MediaId", "OccurredAt" });

            migrationBuilder.CreateIndex(
                name: "IX_history_OrderId_EventType_MutationId",
                schema: "orders",
                table: "history",
                columns: new[] { "OrderId", "EventType", "MutationId" });

            migrationBuilder.CreateIndex(
                name: "IX_history_OrderId_EventType_ObjectId",
                schema: "orders",
                table: "history",
                columns: new[] { "OrderId", "EventType", "ObjectId" });

            migrationBuilder.CreateIndex(
                name: "IX_history_OrderId_EventType_RequestId",
                schema: "orders",
                table: "history",
                columns: new[] { "OrderId", "EventType", "RequestId" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_history_OrderId_EventType_MediaId_OccurredAt",
                schema: "orders",
                table: "history");

            migrationBuilder.DropIndex(
                name: "IX_history_OrderId_EventType_MutationId",
                schema: "orders",
                table: "history");

            migrationBuilder.DropIndex(
                name: "IX_history_OrderId_EventType_ObjectId",
                schema: "orders",
                table: "history");

            migrationBuilder.DropIndex(
                name: "IX_history_OrderId_EventType_RequestId",
                schema: "orders",
                table: "history");

            migrationBuilder.DropColumn(
                name: "MediaId",
                schema: "orders",
                table: "history");

            migrationBuilder.DropColumn(
                name: "MutationId",
                schema: "orders",
                table: "history");

            migrationBuilder.DropColumn(
                name: "ObjectId",
                schema: "orders",
                table: "history");

            migrationBuilder.DropColumn(
                name: "RequestId",
                schema: "orders",
                table: "history");

            migrationBuilder.DropColumn(
                name: "SyncRefId",
                schema: "orders",
                table: "history");
        }
    }
}
