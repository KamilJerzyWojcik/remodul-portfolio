using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Remodul.Api.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class Orders_RealtimeEvents_RenameProtocolFingerprint : Migration
    {
        // Schema drift repair: the original 20260421213613_OrdersRealtimeEvents migration was
        // edited in place after apply during the Protocol -> WorkDocumentation terminology
        // refactor. Existing local/dev databases still have the old "ProtocolFingerprint"
        // column, while entity + EF configuration + model snapshot already expect
        // "WorkDocumentationFingerprint". This migration brings the live schema back in sync.
        // Migration is idempotent because the prior 20260421213613_OrdersRealtimeEvents
        // migration was edited in place after release: dev databases that already migrated
        // before the rename still have the legacy "ProtocolFingerprint" column, but freshly
        // provisioned databases (e.g. integration test sessions) already get the
        // post-rename "WorkDocumentationFingerprint" column from the edited prior migration.
        // Guarding with information_schema ensures both code paths converge cleanly.
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""
                DO $$
                BEGIN
                    IF EXISTS (
                        SELECT 1 FROM information_schema.columns
                        WHERE table_schema = 'orders'
                          AND table_name = 'realtime_events'
                          AND column_name = 'ProtocolFingerprint'
                    ) THEN
                        ALTER TABLE orders.realtime_events
                            RENAME COLUMN "ProtocolFingerprint" TO "WorkDocumentationFingerprint";
                    END IF;
                END$$;
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""
                DO $$
                BEGIN
                    IF EXISTS (
                        SELECT 1 FROM information_schema.columns
                        WHERE table_schema = 'orders'
                          AND table_name = 'realtime_events'
                          AND column_name = 'WorkDocumentationFingerprint'
                    ) THEN
                        ALTER TABLE orders.realtime_events
                            RENAME COLUMN "WorkDocumentationFingerprint" TO "ProtocolFingerprint";
                    END IF;
                END$$;
                """);
        }
    }
}
