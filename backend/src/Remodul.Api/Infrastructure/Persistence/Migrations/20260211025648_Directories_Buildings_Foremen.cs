using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Remodul.Api.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class Directories_Buildings_Foremen : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "directories_buildings",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    ClientAccountId = table.Column<Guid>(type: "uuid", nullable: false),
                    Title = table.Column<string>(type: "character varying(300)", maxLength: 300, nullable: false),
                    Address = table.Column<string>(type: "character varying(300)", maxLength: 300, nullable: false),
                    City = table.Column<string>(type: "character varying(150)", maxLength: 150, nullable: false),
                    InternalNumber = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    FranchiseeFirstName = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    FranchiseeLastName = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    FranchiseePhone = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    PartnerFirstName = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    PartnerLastName = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    PartnerPhone = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false)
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

            migrationBuilder.CreateTable(
                name: "directories_foremen",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    ContractorAccountId = table.Column<Guid>(type: "uuid", nullable: false),
                    FirstName = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    LastName = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    Phone = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_directories_foremen", x => x.Id);
                    table.ForeignKey(
                        name: "FK_directories_foremen_iam_accounts_ContractorAccountId",
                        column: x => x.ContractorAccountId,
                        principalTable: "iam_accounts",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "directories_foreman_bookings",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    ForemanId = table.Column<Guid>(type: "uuid", nullable: false),
                    Date = table.Column<DateOnly>(type: "date", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_directories_foreman_bookings", x => x.Id);
                    table.ForeignKey(
                        name: "FK_directories_foreman_bookings_directories_foremen_ForemanId",
                        column: x => x.ForemanId,
                        principalTable: "directories_foremen",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_directories_buildings_ClientAccountId_Title",
                table: "directories_buildings",
                columns: new[] { "ClientAccountId", "Title" });

            migrationBuilder.CreateIndex(
                name: "IX_directories_foreman_bookings_ForemanId_Date",
                table: "directories_foreman_bookings",
                columns: new[] { "ForemanId", "Date" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_directories_foremen_ContractorAccountId_LastName_FirstName",
                table: "directories_foremen",
                columns: new[] { "ContractorAccountId", "LastName", "FirstName" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "directories_buildings");

            migrationBuilder.DropTable(
                name: "directories_foreman_bookings");

            migrationBuilder.DropTable(
                name: "directories_foremen");
        }
    }
}
