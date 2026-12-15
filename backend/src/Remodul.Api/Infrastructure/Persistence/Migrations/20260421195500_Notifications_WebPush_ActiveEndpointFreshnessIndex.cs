using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Remodul.Api.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class Notifications_WebPush_ActiveEndpointFreshnessIndex : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateIndex(
                name: "IX_notif_web_push_active_endpoint_updated",
                table: "notifications_web_push_subscriptions",
                columns: new[] { "IsActive", "Endpoint", "UpdatedAtUtc" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_notif_web_push_active_endpoint_updated",
                table: "notifications_web_push_subscriptions");
        }
    }
}
