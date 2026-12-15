using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Remodul.Api.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class Orders_RenameOrdersV2SchemaAndTables : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_orders_v2_active_partners_orders_v2_partners_PartnerId",
                table: "orders_v2_active_partners");

            migrationBuilder.DropForeignKey(
                name: "FK_orders_v2_actor_profiles_iam_accounts_AccountId",
                table: "orders_v2_actor_profiles");

            migrationBuilder.DropForeignKey(
                name: "FK_orders_v2_actor_profiles_iam_accounts_TenantAccountId",
                table: "orders_v2_actor_profiles");

            migrationBuilder.DropForeignKey(
                name: "FK_orders_v2_exception_decisions_iam_accounts_DecidedByAccount~",
                table: "orders_v2_exception_decisions");

            migrationBuilder.DropForeignKey(
                name: "FK_orders_v2_exception_decisions_orders_v2_orders_OrderId",
                table: "orders_v2_exception_decisions");

            migrationBuilder.DropForeignKey(
                name: "FK_orders_v2_history_iam_accounts_ActorAccountId",
                table: "orders_v2_history");

            migrationBuilder.DropForeignKey(
                name: "FK_orders_v2_history_orders_v2_orders_OrderId",
                table: "orders_v2_history");

            migrationBuilder.DropForeignKey(
                name: "FK_orders_v2_notification_reads_iam_accounts_ReaderAccountId",
                table: "orders_v2_notification_reads");

            migrationBuilder.DropForeignKey(
                name: "FK_orders_v2_notification_reads_orders_v2_history_HistoryEntry~",
                table: "orders_v2_notification_reads");

            migrationBuilder.DropForeignKey(
                name: "FK_orders_v2_orders_iam_accounts_ClientAccountId",
                table: "orders_v2_orders");

            migrationBuilder.DropForeignKey(
                name: "FK_orders_v2_orders_iam_accounts_ContractorAccountId",
                table: "orders_v2_orders");

            migrationBuilder.DropForeignKey(
                name: "FK_orders_v2_orders_orders_v2_active_partners_PartnerId",
                table: "orders_v2_orders");

            migrationBuilder.DropForeignKey(
                name: "FK_orders_v2_partners_iam_accounts_ClientAccountId",
                table: "orders_v2_partners");

            migrationBuilder.DropForeignKey(
                name: "FK_orders_v2_subcontractor_assignments_orders_v2_orders_OrderI~",
                table: "orders_v2_subcontractor_assignments");

            migrationBuilder.DropForeignKey(
                name: "FK_orders_v2_subcontractor_assignments_orders_v2_subcontractor~",
                table: "orders_v2_subcontractor_assignments");

            migrationBuilder.DropForeignKey(
                name: "FK_orders_v2_subcontractors_iam_accounts_AccountId",
                table: "orders_v2_subcontractors");

            migrationBuilder.DropForeignKey(
                name: "FK_orders_v2_subcontractors_iam_accounts_ContractorAccountId",
                table: "orders_v2_subcontractors");

            migrationBuilder.DropForeignKey(
                name: "FK_orders_v2_workers_iam_accounts_ContractorAccountId",
                table: "orders_v2_workers");

            migrationBuilder.DropForeignKey(
                name: "FK_orders_v2_workers_orders_v2_subcontractors_SubcontractorId",
                table: "orders_v2_workers");

            migrationBuilder.DropForeignKey(
                name: "FK_orders_v2_workers_orders_v2_subcontractors_SubcontractorId_~",
                table: "orders_v2_workers");

            migrationBuilder.DropPrimaryKey(
                name: "PK_orders_v2_workers",
                table: "orders_v2_workers");

            migrationBuilder.DropUniqueConstraint(
                name: "AK_orders_v2_subcontractors_Id_ContractorAccountId",
                table: "orders_v2_subcontractors");

            migrationBuilder.DropPrimaryKey(
                name: "PK_orders_v2_subcontractors",
                table: "orders_v2_subcontractors");

            migrationBuilder.DropPrimaryKey(
                name: "PK_orders_v2_subcontractor_assignments",
                table: "orders_v2_subcontractor_assignments");

            migrationBuilder.DropCheckConstraint(
                name: "CK_orders_v2_subcontractor_assignments_crew_status",
                table: "orders_v2_subcontractor_assignments");

            migrationBuilder.DropPrimaryKey(
                name: "PK_orders_v2_partners",
                table: "orders_v2_partners");

            migrationBuilder.DropUniqueConstraint(
                name: "AK_orders_v2_orders_Id_ContractorAccountId",
                table: "orders_v2_orders");

            migrationBuilder.DropPrimaryKey(
                name: "PK_orders_v2_orders",
                table: "orders_v2_orders");

            migrationBuilder.DropCheckConstraint(
                name: "CK_orders_v2_orders_business_status",
                table: "orders_v2_orders");

            migrationBuilder.DropCheckConstraint(
                name: "CK_orders_v2_orders_exception_justification",
                table: "orders_v2_orders");

            migrationBuilder.DropCheckConstraint(
                name: "CK_orders_v2_orders_form_stage",
                table: "orders_v2_orders");

            migrationBuilder.DropPrimaryKey(
                name: "PK_orders_v2_notification_reads",
                table: "orders_v2_notification_reads");

            migrationBuilder.DropPrimaryKey(
                name: "PK_orders_v2_history",
                table: "orders_v2_history");

            migrationBuilder.DropPrimaryKey(
                name: "PK_orders_v2_exception_decisions",
                table: "orders_v2_exception_decisions");

            migrationBuilder.DropCheckConstraint(
                name: "CK_orders_v2_exception_decisions_decision",
                table: "orders_v2_exception_decisions");

            migrationBuilder.DropPrimaryKey(
                name: "PK_orders_v2_actor_profiles",
                table: "orders_v2_actor_profiles");

            migrationBuilder.DropCheckConstraint(
                name: "CK_orders_v2_actor_profiles_orders_role",
                table: "orders_v2_actor_profiles");

            migrationBuilder.DropPrimaryKey(
                name: "PK_orders_v2_active_partners",
                table: "orders_v2_active_partners");

            migrationBuilder.EnsureSchema(
                name: "orders");

            migrationBuilder.RenameTable(
                name: "orders_v2_workers",
                newName: "workers",
                newSchema: "orders");

            migrationBuilder.RenameTable(
                name: "orders_v2_subcontractors",
                newName: "subcontractors",
                newSchema: "orders");

            migrationBuilder.RenameTable(
                name: "orders_v2_subcontractor_assignments",
                newName: "subcontractor_assignments",
                newSchema: "orders");

            migrationBuilder.RenameTable(
                name: "orders_v2_partners",
                newName: "partners",
                newSchema: "orders");

            migrationBuilder.RenameTable(
                name: "orders_v2_orders",
                newName: "orders",
                newSchema: "orders");

            migrationBuilder.RenameTable(
                name: "orders_v2_notification_reads",
                newName: "notification_reads",
                newSchema: "orders");

            migrationBuilder.RenameTable(
                name: "orders_v2_history",
                newName: "history",
                newSchema: "orders");

            migrationBuilder.RenameTable(
                name: "orders_v2_exception_decisions",
                newName: "exception_decisions",
                newSchema: "orders");

            migrationBuilder.RenameTable(
                name: "orders_v2_actor_profiles",
                newName: "actor_profiles",
                newSchema: "orders");

            migrationBuilder.RenameTable(
                name: "orders_v2_active_partners",
                newName: "active_partners",
                newSchema: "orders");

            migrationBuilder.RenameIndex(
                name: "IX_orders_v2_workers_SubcontractorId_Email",
                schema: "orders",
                table: "workers",
                newName: "IX_workers_SubcontractorId_Email");

            migrationBuilder.RenameIndex(
                name: "IX_orders_v2_workers_SubcontractorId_ContractorAccountId",
                schema: "orders",
                table: "workers",
                newName: "IX_workers_SubcontractorId_ContractorAccountId");

            migrationBuilder.RenameIndex(
                name: "IX_orders_v2_workers_ContractorAccountId",
                schema: "orders",
                table: "workers",
                newName: "IX_workers_ContractorAccountId");

            migrationBuilder.RenameIndex(
                name: "IX_orders_v2_subcontractors_ContractorAccountId_Email",
                schema: "orders",
                table: "subcontractors",
                newName: "IX_subcontractors_ContractorAccountId_Email");

            migrationBuilder.RenameIndex(
                name: "IX_orders_v2_subcontractors_AccountId",
                schema: "orders",
                table: "subcontractors",
                newName: "IX_subcontractors_AccountId");

            migrationBuilder.RenameIndex(
                name: "IX_orders_v2_subcontractor_assignments_SubcontractorId_Contrac~",
                schema: "orders",
                table: "subcontractor_assignments",
                newName: "IX_subcontractor_assignments_SubcontractorId_ContractorAccount~");

            migrationBuilder.RenameIndex(
                name: "IX_orders_v2_subcontractor_assignments_OrderId_SubcontractorId",
                schema: "orders",
                table: "subcontractor_assignments",
                newName: "IX_subcontractor_assignments_OrderId_SubcontractorId");

            migrationBuilder.RenameIndex(
                name: "IX_orders_v2_subcontractor_assignments_OrderId_ContractorAccou~",
                schema: "orders",
                table: "subcontractor_assignments",
                newName: "IX_subcontractor_assignments_OrderId_ContractorAccountId");

            migrationBuilder.RenameIndex(
                name: "IX_orders_v2_partners_ClientAccountId_Email",
                schema: "orders",
                table: "partners",
                newName: "IX_partners_ClientAccountId_Email");

            migrationBuilder.RenameIndex(
                name: "IX_orders_v2_orders_PartnerId",
                schema: "orders",
                table: "orders",
                newName: "IX_orders_PartnerId");

            migrationBuilder.RenameIndex(
                name: "IX_orders_v2_orders_OrderNumber",
                schema: "orders",
                table: "orders",
                newName: "IX_orders_OrderNumber");

            migrationBuilder.RenameIndex(
                name: "IX_orders_v2_orders_ContractorAccountId_BusinessStatus_Executi~",
                schema: "orders",
                table: "orders",
                newName: "IX_orders_ContractorAccountId_BusinessStatus_ExecutionDate");

            migrationBuilder.RenameIndex(
                name: "IX_orders_v2_orders_ClientAccountId",
                schema: "orders",
                table: "orders",
                newName: "IX_orders_ClientAccountId");

            migrationBuilder.RenameIndex(
                name: "IX_orders_v2_orders_BusinessStatus_ExecutionDate",
                schema: "orders",
                table: "orders",
                newName: "IX_orders_BusinessStatus_ExecutionDate");

            migrationBuilder.RenameIndex(
                name: "IX_orders_v2_notification_reads_ReaderAccountId",
                schema: "orders",
                table: "notification_reads",
                newName: "IX_notification_reads_ReaderAccountId");

            migrationBuilder.RenameIndex(
                name: "IX_orders_v2_notification_reads_HistoryEntryId_ReaderAccountId",
                schema: "orders",
                table: "notification_reads",
                newName: "IX_notification_reads_HistoryEntryId_ReaderAccountId");

            migrationBuilder.RenameIndex(
                name: "IX_orders_v2_history_OrderId_OccurredAt",
                schema: "orders",
                table: "history",
                newName: "IX_history_OrderId_OccurredAt");

            migrationBuilder.RenameIndex(
                name: "IX_orders_v2_history_ActorAccountId",
                schema: "orders",
                table: "history",
                newName: "IX_history_ActorAccountId");

            migrationBuilder.RenameIndex(
                name: "IX_orders_v2_exception_decisions_OrderId",
                schema: "orders",
                table: "exception_decisions",
                newName: "IX_exception_decisions_OrderId");

            migrationBuilder.RenameIndex(
                name: "IX_orders_v2_exception_decisions_DecidedByAccountId",
                schema: "orders",
                table: "exception_decisions",
                newName: "IX_exception_decisions_DecidedByAccountId");

            migrationBuilder.RenameIndex(
                name: "IX_orders_v2_actor_profiles_TenantAccountId",
                schema: "orders",
                table: "actor_profiles",
                newName: "IX_actor_profiles_TenantAccountId");

            migrationBuilder.AddPrimaryKey(
                name: "PK_workers",
                schema: "orders",
                table: "workers",
                column: "Id");

            migrationBuilder.AddUniqueConstraint(
                name: "AK_subcontractors_Id_ContractorAccountId",
                schema: "orders",
                table: "subcontractors",
                columns: new[] { "Id", "ContractorAccountId" });

            migrationBuilder.AddPrimaryKey(
                name: "PK_subcontractors",
                schema: "orders",
                table: "subcontractors",
                column: "Id");

            migrationBuilder.AddPrimaryKey(
                name: "PK_subcontractor_assignments",
                schema: "orders",
                table: "subcontractor_assignments",
                column: "Id");

            migrationBuilder.AddPrimaryKey(
                name: "PK_partners",
                schema: "orders",
                table: "partners",
                column: "Id");

            migrationBuilder.AddUniqueConstraint(
                name: "AK_orders_Id_ContractorAccountId",
                schema: "orders",
                table: "orders",
                columns: new[] { "Id", "ContractorAccountId" });

            migrationBuilder.AddPrimaryKey(
                name: "PK_orders",
                schema: "orders",
                table: "orders",
                column: "Id");

            migrationBuilder.AddPrimaryKey(
                name: "PK_notification_reads",
                schema: "orders",
                table: "notification_reads",
                column: "Id");

            migrationBuilder.AddPrimaryKey(
                name: "PK_history",
                schema: "orders",
                table: "history",
                column: "Id");

            migrationBuilder.AddPrimaryKey(
                name: "PK_exception_decisions",
                schema: "orders",
                table: "exception_decisions",
                column: "Id");

            migrationBuilder.AddPrimaryKey(
                name: "PK_actor_profiles",
                schema: "orders",
                table: "actor_profiles",
                column: "AccountId");

            migrationBuilder.AddPrimaryKey(
                name: "PK_active_partners",
                schema: "orders",
                table: "active_partners",
                column: "PartnerId");

            migrationBuilder.AddCheckConstraint(
                name: "CK_orders_subcontractor_assignments_crew_status",
                schema: "orders",
                table: "subcontractor_assignments",
                sql: "\"CrewStatus\" IN ('Pending', 'Completed')");

            migrationBuilder.AddCheckConstraint(
                name: "CK_orders_orders_business_status",
                schema: "orders",
                table: "orders",
                sql: "\"BusinessStatus\" IN ('Draft', 'DoUzupelnienia', 'Gotowe72h', 'Kara72h', 'WRealizacji', 'WystawianieFaktury', 'FakturaWystawiona', 'Zamkniete', 'Odwolane')");

            migrationBuilder.AddCheckConstraint(
                name: "CK_orders_orders_exception_justification",
                schema: "orders",
                table: "orders",
                sql: "NOT \"ExceptionMode\" OR (\"ExceptionJustification\" IS NOT NULL AND length(trim(\"ExceptionJustification\")) > 0)");

            migrationBuilder.AddCheckConstraint(
                name: "CK_orders_orders_form_stage",
                schema: "orders",
                table: "orders",
                sql: "\"FormStage\" IN ('Inicjalizacja', 'ZbieranieInformacji', 'WRealizacji', 'WystawianieFaktury')");

            migrationBuilder.AddCheckConstraint(
                name: "CK_orders_exception_decisions_decision",
                schema: "orders",
                table: "exception_decisions",
                sql: "\"Decision\" IN ('Approved', 'Rejected')");

            migrationBuilder.AddCheckConstraint(
                name: "CK_orders_actor_profiles_orders_role",
                schema: "orders",
                table: "actor_profiles",
                sql: "\"OrdersRole\" IN ('Klient', 'Specjalista', 'Partner', 'Wykonawca', 'Koordynator', 'Podwykonawca', 'Pracownik')");

            migrationBuilder.AddForeignKey(
                name: "FK_active_partners_partners_PartnerId",
                schema: "orders",
                table: "active_partners",
                column: "PartnerId",
                principalSchema: "orders",
                principalTable: "partners",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_actor_profiles_iam_accounts_AccountId",
                schema: "orders",
                table: "actor_profiles",
                column: "AccountId",
                principalTable: "iam_accounts",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_actor_profiles_iam_accounts_TenantAccountId",
                schema: "orders",
                table: "actor_profiles",
                column: "TenantAccountId",
                principalTable: "iam_accounts",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_exception_decisions_iam_accounts_DecidedByAccountId",
                schema: "orders",
                table: "exception_decisions",
                column: "DecidedByAccountId",
                principalTable: "iam_accounts",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_exception_decisions_orders_OrderId",
                schema: "orders",
                table: "exception_decisions",
                column: "OrderId",
                principalSchema: "orders",
                principalTable: "orders",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_history_iam_accounts_ActorAccountId",
                schema: "orders",
                table: "history",
                column: "ActorAccountId",
                principalTable: "iam_accounts",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_history_orders_OrderId",
                schema: "orders",
                table: "history",
                column: "OrderId",
                principalSchema: "orders",
                principalTable: "orders",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_notification_reads_history_HistoryEntryId",
                schema: "orders",
                table: "notification_reads",
                column: "HistoryEntryId",
                principalSchema: "orders",
                principalTable: "history",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_notification_reads_iam_accounts_ReaderAccountId",
                schema: "orders",
                table: "notification_reads",
                column: "ReaderAccountId",
                principalTable: "iam_accounts",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_orders_active_partners_PartnerId",
                schema: "orders",
                table: "orders",
                column: "PartnerId",
                principalSchema: "orders",
                principalTable: "active_partners",
                principalColumn: "PartnerId",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_orders_iam_accounts_ClientAccountId",
                schema: "orders",
                table: "orders",
                column: "ClientAccountId",
                principalTable: "iam_accounts",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_orders_iam_accounts_ContractorAccountId",
                schema: "orders",
                table: "orders",
                column: "ContractorAccountId",
                principalTable: "iam_accounts",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_partners_iam_accounts_ClientAccountId",
                schema: "orders",
                table: "partners",
                column: "ClientAccountId",
                principalTable: "iam_accounts",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_subcontractor_assignments_orders_OrderId_ContractorAccountId",
                schema: "orders",
                table: "subcontractor_assignments",
                columns: new[] { "OrderId", "ContractorAccountId" },
                principalSchema: "orders",
                principalTable: "orders",
                principalColumns: new[] { "Id", "ContractorAccountId" },
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_subcontractor_assignments_subcontractors_SubcontractorId_Co~",
                schema: "orders",
                table: "subcontractor_assignments",
                columns: new[] { "SubcontractorId", "ContractorAccountId" },
                principalSchema: "orders",
                principalTable: "subcontractors",
                principalColumns: new[] { "Id", "ContractorAccountId" },
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_subcontractors_iam_accounts_AccountId",
                schema: "orders",
                table: "subcontractors",
                column: "AccountId",
                principalTable: "iam_accounts",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_subcontractors_iam_accounts_ContractorAccountId",
                schema: "orders",
                table: "subcontractors",
                column: "ContractorAccountId",
                principalTable: "iam_accounts",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_workers_iam_accounts_ContractorAccountId",
                schema: "orders",
                table: "workers",
                column: "ContractorAccountId",
                principalTable: "iam_accounts",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_workers_subcontractors_SubcontractorId",
                schema: "orders",
                table: "workers",
                column: "SubcontractorId",
                principalSchema: "orders",
                principalTable: "subcontractors",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_workers_subcontractors_SubcontractorId_ContractorAccountId",
                schema: "orders",
                table: "workers",
                columns: new[] { "SubcontractorId", "ContractorAccountId" },
                principalSchema: "orders",
                principalTable: "subcontractors",
                principalColumns: new[] { "Id", "ContractorAccountId" },
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_active_partners_partners_PartnerId",
                schema: "orders",
                table: "active_partners");

            migrationBuilder.DropForeignKey(
                name: "FK_actor_profiles_iam_accounts_AccountId",
                schema: "orders",
                table: "actor_profiles");

            migrationBuilder.DropForeignKey(
                name: "FK_actor_profiles_iam_accounts_TenantAccountId",
                schema: "orders",
                table: "actor_profiles");

            migrationBuilder.DropForeignKey(
                name: "FK_exception_decisions_iam_accounts_DecidedByAccountId",
                schema: "orders",
                table: "exception_decisions");

            migrationBuilder.DropForeignKey(
                name: "FK_exception_decisions_orders_OrderId",
                schema: "orders",
                table: "exception_decisions");

            migrationBuilder.DropForeignKey(
                name: "FK_history_iam_accounts_ActorAccountId",
                schema: "orders",
                table: "history");

            migrationBuilder.DropForeignKey(
                name: "FK_history_orders_OrderId",
                schema: "orders",
                table: "history");

            migrationBuilder.DropForeignKey(
                name: "FK_notification_reads_history_HistoryEntryId",
                schema: "orders",
                table: "notification_reads");

            migrationBuilder.DropForeignKey(
                name: "FK_notification_reads_iam_accounts_ReaderAccountId",
                schema: "orders",
                table: "notification_reads");

            migrationBuilder.DropForeignKey(
                name: "FK_orders_active_partners_PartnerId",
                schema: "orders",
                table: "orders");

            migrationBuilder.DropForeignKey(
                name: "FK_orders_iam_accounts_ClientAccountId",
                schema: "orders",
                table: "orders");

            migrationBuilder.DropForeignKey(
                name: "FK_orders_iam_accounts_ContractorAccountId",
                schema: "orders",
                table: "orders");

            migrationBuilder.DropForeignKey(
                name: "FK_partners_iam_accounts_ClientAccountId",
                schema: "orders",
                table: "partners");

            migrationBuilder.DropForeignKey(
                name: "FK_subcontractor_assignments_orders_OrderId_ContractorAccountId",
                schema: "orders",
                table: "subcontractor_assignments");

            migrationBuilder.DropForeignKey(
                name: "FK_subcontractor_assignments_subcontractors_SubcontractorId_Co~",
                schema: "orders",
                table: "subcontractor_assignments");

            migrationBuilder.DropForeignKey(
                name: "FK_subcontractors_iam_accounts_AccountId",
                schema: "orders",
                table: "subcontractors");

            migrationBuilder.DropForeignKey(
                name: "FK_subcontractors_iam_accounts_ContractorAccountId",
                schema: "orders",
                table: "subcontractors");

            migrationBuilder.DropForeignKey(
                name: "FK_workers_iam_accounts_ContractorAccountId",
                schema: "orders",
                table: "workers");

            migrationBuilder.DropForeignKey(
                name: "FK_workers_subcontractors_SubcontractorId",
                schema: "orders",
                table: "workers");

            migrationBuilder.DropForeignKey(
                name: "FK_workers_subcontractors_SubcontractorId_ContractorAccountId",
                schema: "orders",
                table: "workers");

            migrationBuilder.DropPrimaryKey(
                name: "PK_workers",
                schema: "orders",
                table: "workers");

            migrationBuilder.DropUniqueConstraint(
                name: "AK_subcontractors_Id_ContractorAccountId",
                schema: "orders",
                table: "subcontractors");

            migrationBuilder.DropPrimaryKey(
                name: "PK_subcontractors",
                schema: "orders",
                table: "subcontractors");

            migrationBuilder.DropPrimaryKey(
                name: "PK_subcontractor_assignments",
                schema: "orders",
                table: "subcontractor_assignments");

            migrationBuilder.DropCheckConstraint(
                name: "CK_orders_subcontractor_assignments_crew_status",
                schema: "orders",
                table: "subcontractor_assignments");

            migrationBuilder.DropPrimaryKey(
                name: "PK_partners",
                schema: "orders",
                table: "partners");

            migrationBuilder.DropUniqueConstraint(
                name: "AK_orders_Id_ContractorAccountId",
                schema: "orders",
                table: "orders");

            migrationBuilder.DropPrimaryKey(
                name: "PK_orders",
                schema: "orders",
                table: "orders");

            migrationBuilder.DropCheckConstraint(
                name: "CK_orders_orders_business_status",
                schema: "orders",
                table: "orders");

            migrationBuilder.DropCheckConstraint(
                name: "CK_orders_orders_exception_justification",
                schema: "orders",
                table: "orders");

            migrationBuilder.DropCheckConstraint(
                name: "CK_orders_orders_form_stage",
                schema: "orders",
                table: "orders");

            migrationBuilder.DropPrimaryKey(
                name: "PK_notification_reads",
                schema: "orders",
                table: "notification_reads");

            migrationBuilder.DropPrimaryKey(
                name: "PK_history",
                schema: "orders",
                table: "history");

            migrationBuilder.DropPrimaryKey(
                name: "PK_exception_decisions",
                schema: "orders",
                table: "exception_decisions");

            migrationBuilder.DropCheckConstraint(
                name: "CK_orders_exception_decisions_decision",
                schema: "orders",
                table: "exception_decisions");

            migrationBuilder.DropPrimaryKey(
                name: "PK_actor_profiles",
                schema: "orders",
                table: "actor_profiles");

            migrationBuilder.DropCheckConstraint(
                name: "CK_orders_actor_profiles_orders_role",
                schema: "orders",
                table: "actor_profiles");

            migrationBuilder.DropPrimaryKey(
                name: "PK_active_partners",
                schema: "orders",
                table: "active_partners");

            migrationBuilder.RenameTable(
                name: "workers",
                schema: "orders",
                newName: "orders_v2_workers");

            migrationBuilder.RenameTable(
                name: "subcontractors",
                schema: "orders",
                newName: "orders_v2_subcontractors");

            migrationBuilder.RenameTable(
                name: "subcontractor_assignments",
                schema: "orders",
                newName: "orders_v2_subcontractor_assignments");

            migrationBuilder.RenameTable(
                name: "partners",
                schema: "orders",
                newName: "orders_v2_partners");

            migrationBuilder.RenameTable(
                name: "orders",
                schema: "orders",
                newName: "orders_v2_orders");

            migrationBuilder.RenameTable(
                name: "notification_reads",
                schema: "orders",
                newName: "orders_v2_notification_reads");

            migrationBuilder.RenameTable(
                name: "history",
                schema: "orders",
                newName: "orders_v2_history");

            migrationBuilder.RenameTable(
                name: "exception_decisions",
                schema: "orders",
                newName: "orders_v2_exception_decisions");

            migrationBuilder.RenameTable(
                name: "actor_profiles",
                schema: "orders",
                newName: "orders_v2_actor_profiles");

            migrationBuilder.RenameTable(
                name: "active_partners",
                schema: "orders",
                newName: "orders_v2_active_partners");

            migrationBuilder.RenameIndex(
                name: "IX_workers_SubcontractorId_Email",
                table: "orders_v2_workers",
                newName: "IX_orders_v2_workers_SubcontractorId_Email");

            migrationBuilder.RenameIndex(
                name: "IX_workers_SubcontractorId_ContractorAccountId",
                table: "orders_v2_workers",
                newName: "IX_orders_v2_workers_SubcontractorId_ContractorAccountId");

            migrationBuilder.RenameIndex(
                name: "IX_workers_ContractorAccountId",
                table: "orders_v2_workers",
                newName: "IX_orders_v2_workers_ContractorAccountId");

            migrationBuilder.RenameIndex(
                name: "IX_subcontractors_ContractorAccountId_Email",
                table: "orders_v2_subcontractors",
                newName: "IX_orders_v2_subcontractors_ContractorAccountId_Email");

            migrationBuilder.RenameIndex(
                name: "IX_subcontractors_AccountId",
                table: "orders_v2_subcontractors",
                newName: "IX_orders_v2_subcontractors_AccountId");

            migrationBuilder.RenameIndex(
                name: "IX_subcontractor_assignments_SubcontractorId_ContractorAccount~",
                table: "orders_v2_subcontractor_assignments",
                newName: "IX_orders_v2_subcontractor_assignments_SubcontractorId_Contrac~");

            migrationBuilder.RenameIndex(
                name: "IX_subcontractor_assignments_OrderId_SubcontractorId",
                table: "orders_v2_subcontractor_assignments",
                newName: "IX_orders_v2_subcontractor_assignments_OrderId_SubcontractorId");

            migrationBuilder.RenameIndex(
                name: "IX_subcontractor_assignments_OrderId_ContractorAccountId",
                table: "orders_v2_subcontractor_assignments",
                newName: "IX_orders_v2_subcontractor_assignments_OrderId_ContractorAccou~");

            migrationBuilder.RenameIndex(
                name: "IX_partners_ClientAccountId_Email",
                table: "orders_v2_partners",
                newName: "IX_orders_v2_partners_ClientAccountId_Email");

            migrationBuilder.RenameIndex(
                name: "IX_orders_PartnerId",
                table: "orders_v2_orders",
                newName: "IX_orders_v2_orders_PartnerId");

            migrationBuilder.RenameIndex(
                name: "IX_orders_OrderNumber",
                table: "orders_v2_orders",
                newName: "IX_orders_v2_orders_OrderNumber");

            migrationBuilder.RenameIndex(
                name: "IX_orders_ContractorAccountId_BusinessStatus_ExecutionDate",
                table: "orders_v2_orders",
                newName: "IX_orders_v2_orders_ContractorAccountId_BusinessStatus_Executi~");

            migrationBuilder.RenameIndex(
                name: "IX_orders_ClientAccountId",
                table: "orders_v2_orders",
                newName: "IX_orders_v2_orders_ClientAccountId");

            migrationBuilder.RenameIndex(
                name: "IX_orders_BusinessStatus_ExecutionDate",
                table: "orders_v2_orders",
                newName: "IX_orders_v2_orders_BusinessStatus_ExecutionDate");

            migrationBuilder.RenameIndex(
                name: "IX_notification_reads_ReaderAccountId",
                table: "orders_v2_notification_reads",
                newName: "IX_orders_v2_notification_reads_ReaderAccountId");

            migrationBuilder.RenameIndex(
                name: "IX_notification_reads_HistoryEntryId_ReaderAccountId",
                table: "orders_v2_notification_reads",
                newName: "IX_orders_v2_notification_reads_HistoryEntryId_ReaderAccountId");

            migrationBuilder.RenameIndex(
                name: "IX_history_OrderId_OccurredAt",
                table: "orders_v2_history",
                newName: "IX_orders_v2_history_OrderId_OccurredAt");

            migrationBuilder.RenameIndex(
                name: "IX_history_ActorAccountId",
                table: "orders_v2_history",
                newName: "IX_orders_v2_history_ActorAccountId");

            migrationBuilder.RenameIndex(
                name: "IX_exception_decisions_OrderId",
                table: "orders_v2_exception_decisions",
                newName: "IX_orders_v2_exception_decisions_OrderId");

            migrationBuilder.RenameIndex(
                name: "IX_exception_decisions_DecidedByAccountId",
                table: "orders_v2_exception_decisions",
                newName: "IX_orders_v2_exception_decisions_DecidedByAccountId");

            migrationBuilder.RenameIndex(
                name: "IX_actor_profiles_TenantAccountId",
                table: "orders_v2_actor_profiles",
                newName: "IX_orders_v2_actor_profiles_TenantAccountId");

            migrationBuilder.AddPrimaryKey(
                name: "PK_orders_v2_workers",
                table: "orders_v2_workers",
                column: "Id");

            migrationBuilder.AddUniqueConstraint(
                name: "AK_orders_v2_subcontractors_Id_ContractorAccountId",
                table: "orders_v2_subcontractors",
                columns: new[] { "Id", "ContractorAccountId" });

            migrationBuilder.AddPrimaryKey(
                name: "PK_orders_v2_subcontractors",
                table: "orders_v2_subcontractors",
                column: "Id");

            migrationBuilder.AddPrimaryKey(
                name: "PK_orders_v2_subcontractor_assignments",
                table: "orders_v2_subcontractor_assignments",
                column: "Id");

            migrationBuilder.AddPrimaryKey(
                name: "PK_orders_v2_partners",
                table: "orders_v2_partners",
                column: "Id");

            migrationBuilder.AddUniqueConstraint(
                name: "AK_orders_v2_orders_Id_ContractorAccountId",
                table: "orders_v2_orders",
                columns: new[] { "Id", "ContractorAccountId" });

            migrationBuilder.AddPrimaryKey(
                name: "PK_orders_v2_orders",
                table: "orders_v2_orders",
                column: "Id");

            migrationBuilder.AddPrimaryKey(
                name: "PK_orders_v2_notification_reads",
                table: "orders_v2_notification_reads",
                column: "Id");

            migrationBuilder.AddPrimaryKey(
                name: "PK_orders_v2_history",
                table: "orders_v2_history",
                column: "Id");

            migrationBuilder.AddPrimaryKey(
                name: "PK_orders_v2_exception_decisions",
                table: "orders_v2_exception_decisions",
                column: "Id");

            migrationBuilder.AddPrimaryKey(
                name: "PK_orders_v2_actor_profiles",
                table: "orders_v2_actor_profiles",
                column: "AccountId");

            migrationBuilder.AddPrimaryKey(
                name: "PK_orders_v2_active_partners",
                table: "orders_v2_active_partners",
                column: "PartnerId");

            migrationBuilder.AddCheckConstraint(
                name: "CK_orders_v2_subcontractor_assignments_crew_status",
                table: "orders_v2_subcontractor_assignments",
                sql: "\"CrewStatus\" IN ('Pending', 'Completed')");

            migrationBuilder.AddCheckConstraint(
                name: "CK_orders_v2_orders_business_status",
                table: "orders_v2_orders",
                sql: "\"BusinessStatus\" IN ('Draft', 'DoUzupelnienia', 'Gotowe72h', 'Kara72h', 'WRealizacji', 'WystawianieFaktury', 'FakturaWystawiona', 'Zamkniete', 'Odwolane')");

            migrationBuilder.AddCheckConstraint(
                name: "CK_orders_v2_orders_exception_justification",
                table: "orders_v2_orders",
                sql: "NOT \"ExceptionMode\" OR (\"ExceptionJustification\" IS NOT NULL AND length(trim(\"ExceptionJustification\")) > 0)");

            migrationBuilder.AddCheckConstraint(
                name: "CK_orders_v2_orders_form_stage",
                table: "orders_v2_orders",
                sql: "\"FormStage\" IN ('Inicjalizacja', 'ZbieranieInformacji', 'WRealizacji', 'WystawianieFaktury')");

            migrationBuilder.AddCheckConstraint(
                name: "CK_orders_v2_exception_decisions_decision",
                table: "orders_v2_exception_decisions",
                sql: "\"Decision\" IN ('Approved', 'Rejected')");

            migrationBuilder.AddCheckConstraint(
                name: "CK_orders_v2_actor_profiles_orders_role",
                table: "orders_v2_actor_profiles",
                sql: "\"OrdersRole\" IN ('Klient', 'Specjalista', 'Partner', 'Wykonawca', 'Koordynator', 'Podwykonawca', 'Pracownik')");

            migrationBuilder.AddForeignKey(
                name: "FK_orders_v2_active_partners_orders_v2_partners_PartnerId",
                table: "orders_v2_active_partners",
                column: "PartnerId",
                principalTable: "orders_v2_partners",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_orders_v2_actor_profiles_iam_accounts_AccountId",
                table: "orders_v2_actor_profiles",
                column: "AccountId",
                principalTable: "iam_accounts",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_orders_v2_actor_profiles_iam_accounts_TenantAccountId",
                table: "orders_v2_actor_profiles",
                column: "TenantAccountId",
                principalTable: "iam_accounts",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_orders_v2_exception_decisions_iam_accounts_DecidedByAccount~",
                table: "orders_v2_exception_decisions",
                column: "DecidedByAccountId",
                principalTable: "iam_accounts",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_orders_v2_exception_decisions_orders_v2_orders_OrderId",
                table: "orders_v2_exception_decisions",
                column: "OrderId",
                principalTable: "orders_v2_orders",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_orders_v2_history_iam_accounts_ActorAccountId",
                table: "orders_v2_history",
                column: "ActorAccountId",
                principalTable: "iam_accounts",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_orders_v2_history_orders_v2_orders_OrderId",
                table: "orders_v2_history",
                column: "OrderId",
                principalTable: "orders_v2_orders",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_orders_v2_notification_reads_iam_accounts_ReaderAccountId",
                table: "orders_v2_notification_reads",
                column: "ReaderAccountId",
                principalTable: "iam_accounts",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_orders_v2_notification_reads_orders_v2_history_HistoryEntry~",
                table: "orders_v2_notification_reads",
                column: "HistoryEntryId",
                principalTable: "orders_v2_history",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_orders_v2_orders_iam_accounts_ClientAccountId",
                table: "orders_v2_orders",
                column: "ClientAccountId",
                principalTable: "iam_accounts",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_orders_v2_orders_iam_accounts_ContractorAccountId",
                table: "orders_v2_orders",
                column: "ContractorAccountId",
                principalTable: "iam_accounts",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_orders_v2_orders_orders_v2_active_partners_PartnerId",
                table: "orders_v2_orders",
                column: "PartnerId",
                principalTable: "orders_v2_active_partners",
                principalColumn: "PartnerId",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_orders_v2_partners_iam_accounts_ClientAccountId",
                table: "orders_v2_partners",
                column: "ClientAccountId",
                principalTable: "iam_accounts",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_orders_v2_subcontractor_assignments_orders_v2_orders_OrderI~",
                table: "orders_v2_subcontractor_assignments",
                columns: new[] { "OrderId", "ContractorAccountId" },
                principalTable: "orders_v2_orders",
                principalColumns: new[] { "Id", "ContractorAccountId" },
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_orders_v2_subcontractor_assignments_orders_v2_subcontractor~",
                table: "orders_v2_subcontractor_assignments",
                columns: new[] { "SubcontractorId", "ContractorAccountId" },
                principalTable: "orders_v2_subcontractors",
                principalColumns: new[] { "Id", "ContractorAccountId" },
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_orders_v2_subcontractors_iam_accounts_AccountId",
                table: "orders_v2_subcontractors",
                column: "AccountId",
                principalTable: "iam_accounts",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_orders_v2_subcontractors_iam_accounts_ContractorAccountId",
                table: "orders_v2_subcontractors",
                column: "ContractorAccountId",
                principalTable: "iam_accounts",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_orders_v2_workers_iam_accounts_ContractorAccountId",
                table: "orders_v2_workers",
                column: "ContractorAccountId",
                principalTable: "iam_accounts",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_orders_v2_workers_orders_v2_subcontractors_SubcontractorId",
                table: "orders_v2_workers",
                column: "SubcontractorId",
                principalTable: "orders_v2_subcontractors",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_orders_v2_workers_orders_v2_subcontractors_SubcontractorId_~",
                table: "orders_v2_workers",
                columns: new[] { "SubcontractorId", "ContractorAccountId" },
                principalTable: "orders_v2_subcontractors",
                principalColumns: new[] { "Id", "ContractorAccountId" },
                onDelete: ReferentialAction.Restrict);
        }
    }
}
