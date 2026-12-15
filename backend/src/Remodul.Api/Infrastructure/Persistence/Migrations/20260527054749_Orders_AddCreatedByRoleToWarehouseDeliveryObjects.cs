using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Remodul.Api.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class Orders_AddCreatedByRoleToWarehouseDeliveryObjects : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "CreatedByRole",
                schema: "orders",
                table: "warehouse_delivery_objects",
                type: "character varying(32)",
                maxLength: 32,
                nullable: false,
                defaultValue: "specialist");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "CreatedByRole",
                schema: "orders",
                table: "warehouse_delivery_objects");
        }
    }
}
