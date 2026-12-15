using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Remodul.Api.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class Collaboration_Partnerships : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "collaboration_partnerships",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    ClientAccountId = table.Column<Guid>(type: "uuid", nullable: false),
                    ContractorAccountId = table.Column<Guid>(type: "uuid", nullable: false),
                    IsArchived = table.Column<bool>(type: "boolean", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_collaboration_partnerships", x => x.Id);
                    table.ForeignKey(
                        name: "FK_collaboration_partnerships_iam_accounts_ClientAccountId",
                        column: x => x.ClientAccountId,
                        principalTable: "iam_accounts",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_collaboration_partnerships_iam_accounts_ContractorAccountId",
                        column: x => x.ContractorAccountId,
                        principalTable: "iam_accounts",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_collaboration_partnerships_ClientAccountId_ContractorAccoun~",
                table: "collaboration_partnerships",
                columns: new[] { "ClientAccountId", "ContractorAccountId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_collaboration_partnerships_ContractorAccountId",
                table: "collaboration_partnerships",
                column: "ContractorAccountId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "collaboration_partnerships");
        }
    }
}
