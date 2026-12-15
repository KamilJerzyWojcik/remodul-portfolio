using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Remodul.Api.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class Iam_AccountKind_ActorClassification : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "AccountKind",
                table: "iam_accounts",
                type: "integer",
                nullable: true);

            migrationBuilder.Sql(
                """
                UPDATE "iam_accounts"
                SET "AccountKind" = 1
                WHERE "Role" = 1;
                """);

            migrationBuilder.Sql(
                """
                UPDATE "iam_accounts" AS account
                SET "AccountKind" = 3
                WHERE EXISTS (
                    SELECT 1
                    FROM orders.actor_profiles AS profile
                    WHERE profile."AccountId" = account."Id"
                );
                """);

            migrationBuilder.Sql(
                """
                UPDATE "iam_accounts"
                SET "AccountKind" = 2
                WHERE "AccountKind" IS NULL;
                """);

            migrationBuilder.AlterColumn<int>(
                name: "AccountKind",
                table: "iam_accounts",
                type: "integer",
                nullable: false,
                defaultValue: 2,
                oldClrType: typeof(int),
                oldType: "integer",
                oldNullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "AccountKind",
                table: "iam_accounts");
        }
    }
}
