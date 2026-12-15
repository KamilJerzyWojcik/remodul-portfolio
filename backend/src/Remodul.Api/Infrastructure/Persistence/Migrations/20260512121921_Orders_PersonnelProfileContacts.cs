using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Remodul.Api.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class Orders_PersonnelProfileContacts : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "Email",
                schema: "orders",
                table: "actor_profiles",
                type: "character varying(200)",
                maxLength: 200,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "FirstName",
                schema: "orders",
                table: "actor_profiles",
                type: "character varying(120)",
                maxLength: 120,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "LastName",
                schema: "orders",
                table: "actor_profiles",
                type: "character varying(120)",
                maxLength: 120,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Phone",
                schema: "orders",
                table: "actor_profiles",
                type: "character varying(64)",
                maxLength: 64,
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "Email",
                schema: "orders",
                table: "actor_profiles");

            migrationBuilder.DropColumn(
                name: "FirstName",
                schema: "orders",
                table: "actor_profiles");

            migrationBuilder.DropColumn(
                name: "LastName",
                schema: "orders",
                table: "actor_profiles");

            migrationBuilder.DropColumn(
                name: "Phone",
                schema: "orders",
                table: "actor_profiles");
        }
    }
}
