using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Remodul.Api.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class OrdersV2_FourStages_And_InvoiceStage : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_orders_v2_orders_business_status",
                table: "orders_v2_orders");

            migrationBuilder.DropCheckConstraint(
                name: "CK_orders_v2_orders_form_stage",
                table: "orders_v2_orders");

            migrationBuilder.Sql(
                """
                UPDATE orders_v2_orders
                SET "FormStage" = CASE
                    WHEN "FormStage" = 'OrderIntake' THEN 'Inicjalizacja'
                    WHEN "FormStage" = 'TechnicalData' THEN 'ZbieranieInformacji'
                    WHEN "FormStage" = 'SettlementSummary' THEN 'WRealizacji'
                    ELSE "FormStage"
                END;
                """);

            migrationBuilder.AddCheckConstraint(
                name: "CK_orders_v2_orders_business_status",
                table: "orders_v2_orders",
                sql: "\"BusinessStatus\" IN ('Draft', 'DoUzupelnienia', 'Gotowe72h', 'Kara72h', 'WRealizacji', 'WystawianieFaktury', 'FakturaWystawiona', 'Zamkniete', 'Odwolane')");

            migrationBuilder.AddCheckConstraint(
                name: "CK_orders_v2_orders_form_stage",
                table: "orders_v2_orders",
                sql: "\"FormStage\" IN ('Inicjalizacja', 'ZbieranieInformacji', 'WRealizacji', 'WystawianieFaktury')");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_orders_v2_orders_business_status",
                table: "orders_v2_orders");

            migrationBuilder.DropCheckConstraint(
                name: "CK_orders_v2_orders_form_stage",
                table: "orders_v2_orders");

            migrationBuilder.Sql(
                """
                UPDATE orders_v2_orders
                SET "FormStage" = CASE
                    WHEN "FormStage" = 'Inicjalizacja' THEN 'OrderIntake'
                    WHEN "FormStage" = 'ZbieranieInformacji' THEN 'TechnicalData'
                    WHEN "FormStage" IN ('WRealizacji', 'WystawianieFaktury') THEN 'SettlementSummary'
                    ELSE "FormStage"
                END;
                """);

            migrationBuilder.AddCheckConstraint(
                name: "CK_orders_v2_orders_business_status",
                table: "orders_v2_orders",
                sql: "\"BusinessStatus\" IN ('Draft', 'DoUzupelnienia', 'Gotowe72h', 'Kara72h', 'WRealizacji', 'FakturaWystawiona', 'Zamkniete', 'Odwolane')");

            migrationBuilder.AddCheckConstraint(
                name: "CK_orders_v2_orders_form_stage",
                table: "orders_v2_orders",
                sql: "\"FormStage\" IN ('OrderIntake', 'TechnicalData', 'SettlementSummary')");
        }
    }
}
