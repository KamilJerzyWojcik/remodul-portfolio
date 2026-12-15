using Npgsql;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Remodul.Api.IntegrationTests;

public sealed class PostgresDatabaseFixture : IAsyncLifetime
{
    private readonly string _databaseName = $"remodul_it_{Guid.NewGuid():N}";
    private RemodulApiFactory? _factory;
    private readonly string _dbHost = Environment.GetEnvironmentVariable("REMODUL_TEST_DB_HOST") ?? "localhost";
    private readonly int _dbPort = int.TryParse(Environment.GetEnvironmentVariable("REMODUL_TEST_DB_PORT"), out var parsedPort) ? parsedPort : 5432;
    private readonly string _dbUser = Environment.GetEnvironmentVariable("REMODUL_TEST_DB_USER") ?? "remodul";
    private readonly string _dbPassword = Environment.GetEnvironmentVariable("REMODUL_TEST_DB_PASSWORD") ?? "remodul";
    private readonly string _dbAdminDatabase = Environment.GetEnvironmentVariable("REMODUL_TEST_DB_ADMIN_DATABASE") ?? "postgres";

    public RemodulApiFactory Factory => _factory ?? throw new InvalidOperationException("Fixture not initialized.");
    public HttpClient Client { get; private set; } = default!;

    public string ConnectionString => $"Host={_dbHost};Port={_dbPort};Database={_databaseName};Username={_dbUser};Password={_dbPassword}";

    public async Task InitializeAsync()
    {
        await CreateDatabase();

        _factory = new RemodulApiFactory(ConnectionString);
        Client = _factory.CreateClient(new WebApplicationFactoryClientOptions
        {
            HandleCookies = false,
        });
        Client.DefaultRequestHeaders.Add("X-Remodul-Surface", "web");

        using var response = await Client.GetAsync("/health");
        response.EnsureSuccessStatusCode();
    }

    public async Task DisposeAsync()
    {
        Client?.Dispose();
        _factory?.Dispose();

        try
        {
            await DropDatabase();
        }
        catch
        {
            // Keep cleanup resilient when fixture initialization failed before DB creation.
        }
    }

    private async Task CreateDatabase()
    {
        var adminConnectionString = $"Host={_dbHost};Port={_dbPort};Database={_dbAdminDatabase};Username={_dbUser};Password={_dbPassword}";

        await using var connection = new NpgsqlConnection(adminConnectionString);
        await connection.OpenAsync();

        await using (var cmd = connection.CreateCommand())
        {
            cmd.CommandText = $"CREATE DATABASE \"{_databaseName}\"";
            await cmd.ExecuteNonQueryAsync();
        }
    }

    private async Task DropDatabase()
    {
        var adminConnectionString = $"Host={_dbHost};Port={_dbPort};Database={_dbAdminDatabase};Username={_dbUser};Password={_dbPassword}";

        await using var connection = new NpgsqlConnection(adminConnectionString);
        await connection.OpenAsync();

        await using (var terminate = connection.CreateCommand())
        {
            terminate.CommandText = $@"
SELECT pg_terminate_backend(pid)
FROM pg_stat_activity
WHERE datname = '{_databaseName}'
  AND pid <> pg_backend_pid();";
            await terminate.ExecuteNonQueryAsync();
        }

        await using (var cmd = connection.CreateCommand())
        {
            cmd.CommandText = $"DROP DATABASE IF EXISTS \"{_databaseName}\"";
            await cmd.ExecuteNonQueryAsync();
        }
    }
}
