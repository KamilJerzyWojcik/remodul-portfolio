using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Remodul.Api.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class Orders_TypedEnums_CompatV2 : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(
                """
                DO $$
                BEGIN
                    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'orders_role_enum') THEN
                        CREATE TYPE orders_role_enum AS ENUM ('Klient', 'Specjalista', 'Partner', 'Wykonawca', 'Koordynator', 'Podwykonawca', 'Pracownik');
                    END IF;

                    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'orders_form_stage_enum') THEN
                        CREATE TYPE orders_form_stage_enum AS ENUM ('Inicjalizacja', 'ZbieranieInformacji', 'WRealizacji', 'WystawianieFaktury');
                    END IF;

                    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'orders_business_status_enum') THEN
                        CREATE TYPE orders_business_status_enum AS ENUM ('Draft', 'DoUzupelnienia', 'Gotowe72h', 'Kara72h', 'WRealizacji', 'WystawianieFaktury', 'FakturaWystawiona', 'Zamkniete', 'Odwolane');
                    END IF;

                    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'orders_exception_decision_enum') THEN
                        CREATE TYPE orders_exception_decision_enum AS ENUM ('Approved', 'Rejected');
                    END IF;

                    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'orders_crew_status_enum') THEN
                        CREATE TYPE orders_crew_status_enum AS ENUM ('Pending', 'Completed');
                    END IF;
                END
                $$;
                """);

            migrationBuilder.Sql("""ALTER TABLE orders.actor_profiles ADD COLUMN IF NOT EXISTS "OrdersRole_v2" orders_role_enum;""");
            migrationBuilder.Sql("""ALTER TABLE orders.orders ADD COLUMN IF NOT EXISTS "FormStage_v2" orders_form_stage_enum;""");
            migrationBuilder.Sql("""ALTER TABLE orders.orders ADD COLUMN IF NOT EXISTS "BusinessStatus_v2" orders_business_status_enum;""");
            migrationBuilder.Sql("""ALTER TABLE orders.exception_decisions ADD COLUMN IF NOT EXISTS "Decision_v2" orders_exception_decision_enum;""");
            migrationBuilder.Sql("""ALTER TABLE orders.subcontractor_assignments ADD COLUMN IF NOT EXISTS "CrewStatus_v2" orders_crew_status_enum;""");

            migrationBuilder.Sql("""UPDATE orders.actor_profiles SET "OrdersRole_v2" = "OrdersRole"::orders_role_enum WHERE "OrdersRole_v2" IS NULL;""");
            migrationBuilder.Sql("""UPDATE orders.orders SET "FormStage_v2" = "FormStage"::orders_form_stage_enum WHERE "FormStage_v2" IS NULL;""");
            migrationBuilder.Sql("""UPDATE orders.orders SET "BusinessStatus_v2" = "BusinessStatus"::orders_business_status_enum WHERE "BusinessStatus_v2" IS NULL;""");
            migrationBuilder.Sql("""UPDATE orders.exception_decisions SET "Decision_v2" = "Decision"::orders_exception_decision_enum WHERE "Decision_v2" IS NULL;""");
            migrationBuilder.Sql("""UPDATE orders.subcontractor_assignments SET "CrewStatus_v2" = "CrewStatus"::orders_crew_status_enum WHERE "CrewStatus_v2" IS NULL;""");

            migrationBuilder.Sql(
                """
                CREATE OR REPLACE FUNCTION orders.sync_actor_profiles_role_v2()
                RETURNS trigger AS $$
                BEGIN
                    IF NEW."OrdersRole_v2" IS NULL AND NEW."OrdersRole" IS NOT NULL THEN
                        NEW."OrdersRole_v2" := NEW."OrdersRole"::orders_role_enum;
                    ELSIF NEW."OrdersRole_v2" IS NOT NULL AND (NEW."OrdersRole" IS NULL OR NEW."OrdersRole" <> NEW."OrdersRole_v2"::text) THEN
                        NEW."OrdersRole" := NEW."OrdersRole_v2"::text;
                    END IF;

                    RETURN NEW;
                END;
                $$ LANGUAGE plpgsql;
                """);

            migrationBuilder.Sql("""DROP TRIGGER IF EXISTS trg_sync_actor_profiles_role_v2 ON orders.actor_profiles;""");
            migrationBuilder.Sql(
                """
                CREATE TRIGGER trg_sync_actor_profiles_role_v2
                BEFORE INSERT OR UPDATE ON orders.actor_profiles
                FOR EACH ROW
                EXECUTE FUNCTION orders.sync_actor_profiles_role_v2();
                """);

            migrationBuilder.Sql(
                """
                CREATE OR REPLACE FUNCTION orders.sync_orders_stage_status_v2()
                RETURNS trigger AS $$
                BEGIN
                    IF NEW."FormStage_v2" IS NULL AND NEW."FormStage" IS NOT NULL THEN
                        NEW."FormStage_v2" := NEW."FormStage"::orders_form_stage_enum;
                    ELSIF NEW."FormStage_v2" IS NOT NULL AND (NEW."FormStage" IS NULL OR NEW."FormStage" <> NEW."FormStage_v2"::text) THEN
                        NEW."FormStage" := NEW."FormStage_v2"::text;
                    END IF;

                    IF NEW."BusinessStatus_v2" IS NULL AND NEW."BusinessStatus" IS NOT NULL THEN
                        NEW."BusinessStatus_v2" := NEW."BusinessStatus"::orders_business_status_enum;
                    ELSIF NEW."BusinessStatus_v2" IS NOT NULL AND (NEW."BusinessStatus" IS NULL OR NEW."BusinessStatus" <> NEW."BusinessStatus_v2"::text) THEN
                        NEW."BusinessStatus" := NEW."BusinessStatus_v2"::text;
                    END IF;

                    RETURN NEW;
                END;
                $$ LANGUAGE plpgsql;
                """);

            migrationBuilder.Sql("""DROP TRIGGER IF EXISTS trg_sync_orders_stage_status_v2 ON orders.orders;""");
            migrationBuilder.Sql(
                """
                CREATE TRIGGER trg_sync_orders_stage_status_v2
                BEFORE INSERT OR UPDATE ON orders.orders
                FOR EACH ROW
                EXECUTE FUNCTION orders.sync_orders_stage_status_v2();
                """);

            migrationBuilder.Sql(
                """
                CREATE OR REPLACE FUNCTION orders.sync_exception_decision_v2()
                RETURNS trigger AS $$
                BEGIN
                    IF NEW."Decision_v2" IS NULL AND NEW."Decision" IS NOT NULL THEN
                        NEW."Decision_v2" := NEW."Decision"::orders_exception_decision_enum;
                    ELSIF NEW."Decision_v2" IS NOT NULL AND (NEW."Decision" IS NULL OR NEW."Decision" <> NEW."Decision_v2"::text) THEN
                        NEW."Decision" := NEW."Decision_v2"::text;
                    END IF;

                    RETURN NEW;
                END;
                $$ LANGUAGE plpgsql;
                """);

            migrationBuilder.Sql("""DROP TRIGGER IF EXISTS trg_sync_exception_decision_v2 ON orders.exception_decisions;""");
            migrationBuilder.Sql(
                """
                CREATE TRIGGER trg_sync_exception_decision_v2
                BEFORE INSERT OR UPDATE ON orders.exception_decisions
                FOR EACH ROW
                EXECUTE FUNCTION orders.sync_exception_decision_v2();
                """);

            migrationBuilder.Sql(
                """
                CREATE OR REPLACE FUNCTION orders.sync_assignment_crew_status_v2()
                RETURNS trigger AS $$
                BEGIN
                    IF NEW."CrewStatus_v2" IS NULL AND NEW."CrewStatus" IS NOT NULL THEN
                        NEW."CrewStatus_v2" := NEW."CrewStatus"::orders_crew_status_enum;
                    ELSIF NEW."CrewStatus_v2" IS NOT NULL AND (NEW."CrewStatus" IS NULL OR NEW."CrewStatus" <> NEW."CrewStatus_v2"::text) THEN
                        NEW."CrewStatus" := NEW."CrewStatus_v2"::text;
                    END IF;

                    RETURN NEW;
                END;
                $$ LANGUAGE plpgsql;
                """);

            migrationBuilder.Sql("""DROP TRIGGER IF EXISTS trg_sync_assignment_crew_status_v2 ON orders.subcontractor_assignments;""");
            migrationBuilder.Sql(
                """
                CREATE TRIGGER trg_sync_assignment_crew_status_v2
                BEFORE INSERT OR UPDATE ON orders.subcontractor_assignments
                FOR EACH ROW
                EXECUTE FUNCTION orders.sync_assignment_crew_status_v2();
                """);

            migrationBuilder.Sql("""CREATE INDEX IF NOT EXISTS "IX_orders_orders_BusinessStatus_v2_ExecutionDate" ON orders.orders ("BusinessStatus_v2", "ExecutionDate");""");
            migrationBuilder.Sql("""CREATE INDEX IF NOT EXISTS "IX_orders_orders_ContractorAccountId_BusinessStatus_v2_ExecutionDate" ON orders.orders ("ContractorAccountId", "BusinessStatus_v2", "ExecutionDate");""");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""DROP INDEX IF EXISTS "IX_orders_orders_BusinessStatus_v2_ExecutionDate";""");
            migrationBuilder.Sql("""DROP INDEX IF EXISTS "IX_orders_orders_ContractorAccountId_BusinessStatus_v2_ExecutionDate";""");

            migrationBuilder.Sql("""DROP TRIGGER IF EXISTS trg_sync_actor_profiles_role_v2 ON orders.actor_profiles;""");
            migrationBuilder.Sql("""DROP TRIGGER IF EXISTS trg_sync_orders_stage_status_v2 ON orders.orders;""");
            migrationBuilder.Sql("""DROP TRIGGER IF EXISTS trg_sync_exception_decision_v2 ON orders.exception_decisions;""");
            migrationBuilder.Sql("""DROP TRIGGER IF EXISTS trg_sync_assignment_crew_status_v2 ON orders.subcontractor_assignments;""");

            migrationBuilder.Sql("""DROP FUNCTION IF EXISTS orders.sync_actor_profiles_role_v2();""");
            migrationBuilder.Sql("""DROP FUNCTION IF EXISTS orders.sync_orders_stage_status_v2();""");
            migrationBuilder.Sql("""DROP FUNCTION IF EXISTS orders.sync_exception_decision_v2();""");
            migrationBuilder.Sql("""DROP FUNCTION IF EXISTS orders.sync_assignment_crew_status_v2();""");

            migrationBuilder.Sql("""ALTER TABLE orders.actor_profiles DROP COLUMN IF EXISTS "OrdersRole_v2";""");
            migrationBuilder.Sql("""ALTER TABLE orders.orders DROP COLUMN IF EXISTS "FormStage_v2";""");
            migrationBuilder.Sql("""ALTER TABLE orders.orders DROP COLUMN IF EXISTS "BusinessStatus_v2";""");
            migrationBuilder.Sql("""ALTER TABLE orders.exception_decisions DROP COLUMN IF EXISTS "Decision_v2";""");
            migrationBuilder.Sql("""ALTER TABLE orders.subcontractor_assignments DROP COLUMN IF EXISTS "CrewStatus_v2";""");

            migrationBuilder.Sql("""DROP TYPE IF EXISTS orders_role_enum;""");
            migrationBuilder.Sql("""DROP TYPE IF EXISTS orders_form_stage_enum;""");
            migrationBuilder.Sql("""DROP TYPE IF EXISTS orders_business_status_enum;""");
            migrationBuilder.Sql("""DROP TYPE IF EXISTS orders_exception_decision_enum;""");
            migrationBuilder.Sql("""DROP TYPE IF EXISTS orders_crew_status_enum;""");
        }
    }
}
