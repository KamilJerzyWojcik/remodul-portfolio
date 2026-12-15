using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Remodul.Api.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class Directories_RemoveLegacyClientBuildings : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "directories_buildings");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "directories_buildings",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    Address = table.Column<string>(type: "character varying(300)", maxLength: 300, nullable: false),
                    City = table.Column<string>(type: "character varying(150)", maxLength: 150, nullable: false),
                    ClientAccountId = table.Column<Guid>(type: "uuid", nullable: false),
                    FranchiseeFirstName = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    FranchiseeLastName = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    FranchiseePhone = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    InternalNumber = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    PartnerFirstName = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    PartnerLastName = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    PartnerPhone = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    Title = table.Column<string>(type: "character varying(300)", maxLength: 300, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_directories_buildings", x => x.Id);
                    table.ForeignKey(
                        name: "FK_directories_buildings_iam_accounts_ClientAccountId",
                        column: x => x.ClientAccountId,
                        principalTable: "iam_accounts",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_directories_buildings_ClientAccountId_Title",
                table: "directories_buildings",
                columns: new[] { "ClientAccountId", "Title" });
        }
    }
}
