using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Remodul.Api.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class OrdersV2_CoreSchema : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "orders_v2_partners",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    ClientAccountId = table.Column<Guid>(type: "uuid", nullable: false),
                    FirstName = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    LastName = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    Phone = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    Email = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    PasswordHash = table.Column<string>(type: "text", nullable: false),
                    IsActive = table.Column<bool>(type: "boolean", nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_orders_v2_partners", x => x.Id);
                    table.ForeignKey(
                        name: "FK_orders_v2_partners_iam_accounts_ClientAccountId",
                        column: x => x.ClientAccountId,
                        principalTable: "iam_accounts",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "orders_v2_subcontractors",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    ContractorAccountId = table.Column<Guid>(type: "uuid", nullable: false),
                    FirstName = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    LastName = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    Phone = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    Email = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    PasswordHash = table.Column<string>(type: "text", nullable: false),
                    IsActive = table.Column<bool>(type: "boolean", nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_orders_v2_subcontractors", x => x.Id);
                    table.UniqueConstraint("AK_orders_v2_subcontractors_Id_ContractorAccountId", x => new { x.Id, x.ContractorAccountId });
                    table.ForeignKey(
                        name: "FK_orders_v2_subcontractors_iam_accounts_ContractorAccountId",
                        column: x => x.ContractorAccountId,
                        principalTable: "iam_accounts",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "orders_v2_active_partners",
                columns: table => new
                {
                    PartnerId = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_orders_v2_active_partners", x => x.PartnerId);
                    table.ForeignKey(
                        name: "FK_orders_v2_active_partners_orders_v2_partners_PartnerId",
                        column: x => x.PartnerId,
                        principalTable: "orders_v2_partners",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "orders_v2_workers",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    ContractorAccountId = table.Column<Guid>(type: "uuid", nullable: false),
                    SubcontractorId = table.Column<Guid>(type: "uuid", nullable: false),
                    FirstName = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    LastName = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    Phone = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    Email = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    IsActive = table.Column<bool>(type: "boolean", nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_orders_v2_workers", x => x.Id);
                    table.ForeignKey(
                        name: "FK_orders_v2_workers_iam_accounts_ContractorAccountId",
                        column: x => x.ContractorAccountId,
                        principalTable: "iam_accounts",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_orders_v2_workers_orders_v2_subcontractors_SubcontractorId",
                        column: x => x.SubcontractorId,
                        principalTable: "orders_v2_subcontractors",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_orders_v2_workers_orders_v2_subcontractors_SubcontractorId_~",
                        columns: x => new { x.SubcontractorId, x.ContractorAccountId },
                        principalTable: "orders_v2_subcontractors",
                        principalColumns: new[] { "Id", "ContractorAccountId" },
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "orders_v2_orders",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    OrderNumber = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    OrderType = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    ClientAccountId = table.Column<Guid>(type: "uuid", nullable: false),
                    ContractorAccountId = table.Column<Guid>(type: "uuid", nullable: false),
                    PartnerId = table.Column<Guid>(type: "uuid", nullable: false),
                    ExecutionDate = table.Column<DateOnly>(type: "date", nullable: false),
                    FormStage = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    BusinessStatus = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    ExceptionMode = table.Column<bool>(type: "boolean", nullable: false),
                    ExceptionJustification = table.Column<string>(type: "character varying(2000)", maxLength: 2000, nullable: true),
                    Penalty72hApplied = table.Column<bool>(type: "boolean", nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    UpdatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_orders_v2_orders", x => x.Id);
                    table.UniqueConstraint("AK_orders_v2_orders_Id_ContractorAccountId", x => new { x.Id, x.ContractorAccountId });
                    table.CheckConstraint("CK_orders_v2_orders_business_status", "\"BusinessStatus\" IN ('Draft', 'DoUzupelnienia', 'Gotowe72h', 'Kara72h', 'WRealizacji', 'FakturaWystawiona', 'Zamkniete', 'Odwolane')");
                    table.CheckConstraint("CK_orders_v2_orders_exception_justification", "NOT \"ExceptionMode\" OR (\"ExceptionJustification\" IS NOT NULL AND length(trim(\"ExceptionJustification\")) > 0)");
                    table.CheckConstraint("CK_orders_v2_orders_form_stage", "\"FormStage\" IN ('OrderIntake', 'TechnicalData', 'SettlementSummary')");
                    table.ForeignKey(
                        name: "FK_orders_v2_orders_iam_accounts_ClientAccountId",
                        column: x => x.ClientAccountId,
                        principalTable: "iam_accounts",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_orders_v2_orders_iam_accounts_ContractorAccountId",
                        column: x => x.ContractorAccountId,
                        principalTable: "iam_accounts",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_orders_v2_orders_orders_v2_active_partners_PartnerId",
                        column: x => x.PartnerId,
                        principalTable: "orders_v2_active_partners",
                        principalColumn: "PartnerId",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "orders_v2_exception_decisions",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    OrderId = table.Column<Guid>(type: "uuid", nullable: false),
                    Decision = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    DecidedByAccountId = table.Column<Guid>(type: "uuid", nullable: false),
                    DecidedByRole = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    Reason = table.Column<string>(type: "character varying(2000)", maxLength: 2000, nullable: true),
                    DecidedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_orders_v2_exception_decisions", x => x.Id);
                    table.CheckConstraint("CK_orders_v2_exception_decisions_decision", "\"Decision\" IN ('Approved', 'Rejected')");
                    table.ForeignKey(
                        name: "FK_orders_v2_exception_decisions_iam_accounts_DecidedByAccount~",
                        column: x => x.DecidedByAccountId,
                        principalTable: "iam_accounts",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_orders_v2_exception_decisions_orders_v2_orders_OrderId",
                        column: x => x.OrderId,
                        principalTable: "orders_v2_orders",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "orders_v2_history",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    OrderId = table.Column<Guid>(type: "uuid", nullable: false),
                    OccurredAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    EventType = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    ActorRole = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    ActorAccountId = table.Column<Guid>(type: "uuid", nullable: true),
                    PayloadJson = table.Column<string>(type: "text", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_orders_v2_history", x => x.Id);
                    table.ForeignKey(
                        name: "FK_orders_v2_history_iam_accounts_ActorAccountId",
                        column: x => x.ActorAccountId,
                        principalTable: "iam_accounts",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_orders_v2_history_orders_v2_orders_OrderId",
                        column: x => x.OrderId,
                        principalTable: "orders_v2_orders",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "orders_v2_subcontractor_assignments",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    OrderId = table.Column<Guid>(type: "uuid", nullable: false),
                    ContractorAccountId = table.Column<Guid>(type: "uuid", nullable: false),
                    SubcontractorId = table.Column<Guid>(type: "uuid", nullable: false),
                    AssignedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    CrewStatus = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    CrewCompletedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_orders_v2_subcontractor_assignments", x => x.Id);
                    table.CheckConstraint("CK_orders_v2_subcontractor_assignments_crew_status", "\"CrewStatus\" IN ('Pending', 'Completed')");
                    table.ForeignKey(
                        name: "FK_orders_v2_subcontractor_assignments_orders_v2_orders_OrderI~",
                        columns: x => new { x.OrderId, x.ContractorAccountId },
                        principalTable: "orders_v2_orders",
                        principalColumns: new[] { "Id", "ContractorAccountId" },
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_orders_v2_subcontractor_assignments_orders_v2_subcontractor~",
                        columns: x => new { x.SubcontractorId, x.ContractorAccountId },
                        principalTable: "orders_v2_subcontractors",
                        principalColumns: new[] { "Id", "ContractorAccountId" },
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_orders_v2_exception_decisions_DecidedByAccountId",
                table: "orders_v2_exception_decisions",
                column: "DecidedByAccountId");

            migrationBuilder.CreateIndex(
                name: "IX_orders_v2_exception_decisions_OrderId",
                table: "orders_v2_exception_decisions",
                column: "OrderId");

            migrationBuilder.CreateIndex(
                name: "IX_orders_v2_history_ActorAccountId",
                table: "orders_v2_history",
                column: "ActorAccountId");

            migrationBuilder.CreateIndex(
                name: "IX_orders_v2_history_OrderId_OccurredAt",
                table: "orders_v2_history",
                columns: new[] { "OrderId", "OccurredAt" });

            migrationBuilder.CreateIndex(
                name: "IX_orders_v2_orders_BusinessStatus_ExecutionDate",
                table: "orders_v2_orders",
                columns: new[] { "BusinessStatus", "ExecutionDate" });

            migrationBuilder.CreateIndex(
                name: "IX_orders_v2_orders_ClientAccountId",
                table: "orders_v2_orders",
                column: "ClientAccountId");

            migrationBuilder.CreateIndex(
                name: "IX_orders_v2_orders_ContractorAccountId_BusinessStatus_Executi~",
                table: "orders_v2_orders",
                columns: new[] { "ContractorAccountId", "BusinessStatus", "ExecutionDate" });

            migrationBuilder.CreateIndex(
                name: "IX_orders_v2_orders_OrderNumber",
                table: "orders_v2_orders",
                column: "OrderNumber",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_orders_v2_orders_PartnerId",
                table: "orders_v2_orders",
                column: "PartnerId");

            migrationBuilder.CreateIndex(
                name: "IX_orders_v2_partners_ClientAccountId_Email",
                table: "orders_v2_partners",
                columns: new[] { "ClientAccountId", "Email" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_orders_v2_subcontractor_assignments_OrderId_ContractorAccou~",
                table: "orders_v2_subcontractor_assignments",
                columns: new[] { "OrderId", "ContractorAccountId" });

            migrationBuilder.CreateIndex(
                name: "IX_orders_v2_subcontractor_assignments_OrderId_SubcontractorId",
                table: "orders_v2_subcontractor_assignments",
                columns: new[] { "OrderId", "SubcontractorId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_orders_v2_subcontractor_assignments_SubcontractorId_Contrac~",
                table: "orders_v2_subcontractor_assignments",
                columns: new[] { "SubcontractorId", "ContractorAccountId" });

            migrationBuilder.CreateIndex(
                name: "IX_orders_v2_subcontractors_ContractorAccountId_Email",
                table: "orders_v2_subcontractors",
                columns: new[] { "ContractorAccountId", "Email" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_orders_v2_workers_ContractorAccountId",
                table: "orders_v2_workers",
                column: "ContractorAccountId");

            migrationBuilder.CreateIndex(
                name: "IX_orders_v2_workers_SubcontractorId_ContractorAccountId",
                table: "orders_v2_workers",
                columns: new[] { "SubcontractorId", "ContractorAccountId" });

            migrationBuilder.CreateIndex(
                name: "IX_orders_v2_workers_SubcontractorId_Email",
                table: "orders_v2_workers",
                columns: new[] { "SubcontractorId", "Email" },
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "orders_v2_exception_decisions");

            migrationBuilder.DropTable(
                name: "orders_v2_history");

            migrationBuilder.DropTable(
                name: "orders_v2_subcontractor_assignments");

            migrationBuilder.DropTable(
                name: "orders_v2_workers");

            migrationBuilder.DropTable(
                name: "orders_v2_orders");

            migrationBuilder.DropTable(
                name: "orders_v2_subcontractors");

            migrationBuilder.DropTable(
                name: "orders_v2_active_partners");

            migrationBuilder.DropTable(
                name: "orders_v2_partners");
        }
    }
}
