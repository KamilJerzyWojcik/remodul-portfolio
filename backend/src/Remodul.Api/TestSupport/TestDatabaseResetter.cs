using Microsoft.EntityFrameworkCore;

namespace Remodul.Api.TestSupport;

public interface ITestDatabaseResetter
{
    Task Reset(CancellationToken cancellationToken);
}

public sealed class TestDatabaseResetter(DbContext dbContext) : ITestDatabaseResetter
{
    public Task Reset(CancellationToken cancellationToken)
        => dbContext.Database.ExecuteSqlRawAsync(
            """
            DO $$
            DECLARE truncate_stmt text;
            BEGIN
              SELECT
                CASE
                  WHEN COUNT(*) = 0 THEN NULL
                  ELSE
                    'TRUNCATE TABLE '
                    || string_agg(format('%I.%I', schemaname, tablename), ', ')
                    || ' RESTART IDENTITY CASCADE;'
                END
              INTO truncate_stmt
              FROM pg_tables
              WHERE schemaname IN ('public', 'orders')
                AND tablename <> '__EFMigrationsHistory';

              IF truncate_stmt IS NOT NULL THEN
                EXECUTE truncate_stmt;
              END IF;
            END $$;
            """,
            cancellationToken);
}
