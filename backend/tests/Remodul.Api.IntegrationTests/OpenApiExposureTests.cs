using System.Net;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Remodul.Api.IntegrationTests;

public sealed class OpenApiExposureTests(PostgresDatabaseFixture fixture) : IClassFixture<PostgresDatabaseFixture>
{
    private readonly PostgresDatabaseFixture _fixture = fixture;

    [Fact]
    public async Task E2E_exposes_OpenAPI_for_local_ZAP_import()
    {
        using var factory = new RemodulApiFactory(
            _fixture.ConnectionString,
            "E2E",
            new Dictionary<string, string?>
            {
                ["E2E:SkipDbMigrateOnStartup"] = "true",
                ["Seed:AutoSeedAdmin"] = "false",
            });
        using var client = factory.CreateClient(new WebApplicationFactoryClientOptions
        {
            HandleCookies = false,
        });

        using var response = await client.GetAsync("/openapi/v1.json");
        var body = await response.Content.ReadAsStringAsync();

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Contains("\"openapi\"", body);
        Assert.Contains("\"paths\"", body);
    }

    [Fact]
    public async Task Production_does_not_expose_OpenAPI()
    {
        using var factory = new RemodulApiFactory(
            _fixture.ConnectionString,
            "Production",
            new Dictionary<string, string?>
            {
                ["AllowedHosts"] = "remodul.example",
                ["Cors:AllowedOrigins:0"] = "https://app.remodul.example",
                ["E2E:SkipDbMigrateOnStartup"] = "true",
                ["Seed:AutoSeedAdmin"] = "false",
                ["Security:AllowUnsafeDefaultsInProduction"] = "false",
            });
        using var client = factory.CreateClient(new WebApplicationFactoryClientOptions
        {
            BaseAddress = new Uri("https://remodul.example"),
            HandleCookies = false,
        });

        using var response = await client.GetAsync("/openapi/v1.json");

        Assert.Contains(response.StatusCode, new[] { HttpStatusCode.NotFound, HttpStatusCode.Unauthorized });
    }
}
