using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Remodul.Api.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class Notifications_Release_Dispatch_State : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "notifications_release_delivery_results",
                columns: table => new
                {
                    ReleaseId = table.Column<string>(type: "character varying(128)", maxLength: 128, nullable: false),
                    InstallationId = table.Column<string>(type: "character varying(128)", maxLength: 128, nullable: false),
                    Status = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    AttemptCount = table.Column<int>(type: "integer", nullable: false),
                    LastAttemptAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    LastError = table.Column<string>(type: "character varying(2000)", maxLength: 2000, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_notifications_release_delivery_results", x => new { x.ReleaseId, x.InstallationId });
                    table.ForeignKey(
                        name: "FK_notifications_release_delivery_results_notifications_releas~",
                        column: x => x.ReleaseId,
                        principalTable: "notifications_release_announcements",
                        principalColumn: "ReleaseId",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "notifications_release_dispatches",
                columns: table => new
                {
                    ReleaseId = table.Column<string>(type: "character varying(128)", maxLength: 128, nullable: false),
                    Status = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    AttemptCount = table.Column<int>(type: "integer", nullable: false),
                    LastAttemptAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    LeaseExpiresAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    LastError = table.Column<string>(type: "character varying(2000)", maxLength: 2000, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_notifications_release_dispatches", x => x.ReleaseId);
                    table.ForeignKey(
                        name: "FK_notifications_release_dispatches_notifications_release_anno~",
                        column: x => x.ReleaseId,
                        principalTable: "notifications_release_announcements",
                        principalColumn: "ReleaseId",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_notifications_release_delivery_results_Status",
                table: "notifications_release_delivery_results",
                column: "Status");

            migrationBuilder.CreateIndex(
                name: "IX_notifications_release_dispatches_Status",
                table: "notifications_release_dispatches",
                column: "Status");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "notifications_release_delivery_results");

            migrationBuilder.DropTable(
                name: "notifications_release_dispatches");
        }
    }
}
