using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Remodul.Api.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    [DbContext(typeof(Remodul.Api.Infrastructure.Persistence.RemodulDbContext))]
    [Migration("20260224233500_OrdersV2_RemoveAggregateToRemain")]
    public partial class OrdersV2_RemoveAggregateToRemain : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(
                """
                UPDATE orders.history
                SET "PayloadJson" = (("PayloadJson"::jsonb - 'aggregateToRemain')::text)
                WHERE "EventType" = 'TechnicalDataUpdated'
                  AND "PayloadJson" IS NOT NULL
                  AND "PayloadJson"::jsonb ? 'aggregateToRemain';
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            // Irreversible data cleanup: removed key cannot be restored with original value.
        }
    }
}
