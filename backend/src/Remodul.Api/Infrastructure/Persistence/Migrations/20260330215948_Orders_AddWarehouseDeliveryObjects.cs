using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Remodul.Api.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class Orders_AddWarehouseDeliveryObjects : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "warehouse_delivery_objects",
                schema: "orders",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    OrderId = table.Column<Guid>(type: "uuid", nullable: false),
                    ContractorAccountId = table.Column<Guid>(type: "uuid", nullable: false),
                    Name = table.Column<string>(type: "character varying(300)", maxLength: 300, nullable: false),
                    Tag = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    Status = table.Column<string>(type: "character varying(96)", maxLength: 96, nullable: false),
                    Sequence = table.Column<int>(type: "integer", nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    UpdatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_warehouse_delivery_objects", x => x.Id);
                    table.CheckConstraint("CK_orders_warehouse_delivery_objects_status", "\"Status\" = 'Do wysyłki (magazyn klienta)'");
                    table.CheckConstraint("CK_orders_warehouse_delivery_objects_tag", "\"Tag\" = 'Magazyn klienta'");
                    table.ForeignKey(
                        name: "FK_warehouse_delivery_objects_orders_OrderId_ContractorAccount~",
                        columns: x => new { x.OrderId, x.ContractorAccountId },
                        principalSchema: "orders",
                        principalTable: "orders",
                        principalColumns: new[] { "Id", "ContractorAccountId" },
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_warehouse_delivery_objects_OrderId_ContractorAccountId_Sequ~",
                schema: "orders",
                table: "warehouse_delivery_objects",
                columns: new[] { "OrderId", "ContractorAccountId", "Sequence" },
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "warehouse_delivery_objects",
                schema: "orders");
        }
    }
}
