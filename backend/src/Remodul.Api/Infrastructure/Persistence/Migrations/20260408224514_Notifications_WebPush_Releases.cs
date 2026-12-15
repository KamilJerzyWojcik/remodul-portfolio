using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Remodul.Api.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class Notifications_WebPush_Releases : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "notifications_release_announcements",
                columns: table => new
                {
                    ReleaseId = table.Column<string>(type: "character varying(128)", maxLength: 128, nullable: false),
                    GitSha = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    BuiltAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    Title = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    Body = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: false),
                    Url = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: false),
                    PublishedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    PublishedByAccountId = table.Column<Guid>(type: "uuid", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_notifications_release_announcements", x => x.ReleaseId);
                    table.ForeignKey(
                        name: "FK_notifications_release_announcements_iam_accounts_PublishedB~",
                        column: x => x.PublishedByAccountId,
                        principalTable: "iam_accounts",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "notifications_web_push_subscriptions",
                columns: table => new
                {
                    InstallationId = table.Column<string>(type: "character varying(128)", maxLength: 128, nullable: false),
                    Endpoint = table.Column<string>(type: "character varying(2000)", maxLength: 2000, nullable: false),
                    P256Dh = table.Column<string>(type: "character varying(256)", maxLength: 256, nullable: false),
                    Auth = table.Column<string>(type: "character varying(256)", maxLength: 256, nullable: false),
                    ExpirationTimeUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    Channels = table.Column<string[]>(type: "text[]", nullable: false),
                    IsActive = table.Column<bool>(type: "boolean", nullable: false),
                    AccountId = table.Column<Guid>(type: "uuid", nullable: true),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    UpdatedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    DeactivatedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_notifications_web_push_subscriptions", x => x.InstallationId);
                    table.ForeignKey(
                        name: "FK_notifications_web_push_subscriptions_iam_accounts_AccountId",
                        column: x => x.AccountId,
                        principalTable: "iam_accounts",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_notifications_release_announcements_PublishedByAccountId",
                table: "notifications_release_announcements",
                column: "PublishedByAccountId");

            migrationBuilder.CreateIndex(
                name: "IX_notifications_web_push_subscriptions_AccountId",
                table: "notifications_web_push_subscriptions",
                column: "AccountId");

            migrationBuilder.CreateIndex(
                name: "IX_notifications_web_push_subscriptions_IsActive",
                table: "notifications_web_push_subscriptions",
                column: "IsActive");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "notifications_release_announcements");

            migrationBuilder.DropTable(
                name: "notifications_web_push_subscriptions");
        }
    }
}
