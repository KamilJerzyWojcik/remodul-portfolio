using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.Configuration;

namespace Remodul.Api.IntegrationTests;

public sealed class SecurityHardeningTests(PostgresDatabaseFixture fixture) : IClassFixture<PostgresDatabaseFixture>
{
    private const string ProductionAllowedHosts = "example-api-000000000000.europe-central2.run.app";
    private readonly PostgresDatabaseFixture _fixture = fixture;

    [Fact]
    public async Task Test_api_can_be_disabled_in_test_environment_with_security_flag()
    {
        await using var factory = new SecurityFactory(
            _fixture.ConnectionString,
            "Test",
            new Dictionary<string, string?>
            {
                ["Security:EnableTestApi"] = "false",
            });

        using var client = factory.CreateClient();
        using var response = await client.PostAsync("/api/test/reset", content: null);

        Assert.NotEqual(HttpStatusCode.NoContent, response.StatusCode);
    }

    [Fact]
    public async Task Test_clock_can_be_disabled_in_test_environment_with_clock_override_flag()
    {
        await using var factory = new SecurityFactory(
            _fixture.ConnectionString,
            "Test",
            new Dictionary<string, string?>
            {
                ["Testing:AllowClockOverride"] = "false",
            });

        using var client = factory.CreateClient();
        using var response = await client.PostAsJsonAsync("/api/test/clock", new { today = "2026-03-08" });

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task Development_environment_exposes_test_api_only_with_explicit_security_flag()
    {
        await using var factory = new SecurityFactory(
            _fixture.ConnectionString,
            "Development",
            new Dictionary<string, string?>
            {
                ["Security:EnableTestApi"] = "true",
            });

        using var client = factory.CreateClient();
        using var response = await client.PostAsync("/api/test/reset", content: null);

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
    }

    [Fact]
    public async Task Production_environment_does_not_expose_test_api_and_keeps_public_health_and_login()
    {
        await using var factory = new SecurityFactory(
            _fixture.ConnectionString,
            "Production",
            new Dictionary<string, string?>
            {
                ["Seed:AutoSeedAdmin"] = "false",
                ["Security:EnableTestApi"] = "true",
                ["AllowedHosts"] = ProductionAllowedHosts,
            });

        using var client = factory.CreateClient(new WebApplicationFactoryClientOptions
        {
            BaseAddress = new Uri($"https://{ProductionAllowedHosts}"),
        });
        client.DefaultRequestHeaders.Add("X-Remodul-Surface", "web");

        using var health = await client.GetAsync("/health");
        Assert.Equal(HttpStatusCode.OK, health.StatusCode);

        using var login = await client.PostAsJsonAsync("/api/auth/login", new
        {
            login = $"nonexistent_{Guid.NewGuid():N}",
            password = "definitely-invalid-password",
        });

        Assert.Equal(HttpStatusCode.Unauthorized, login.StatusCode);

        using var reset = await client.PostAsync("/api/test/reset", content: null);
        Assert.NotEqual(HttpStatusCode.NoContent, reset.StatusCode);
    }

    [Fact]
    public async Task Production_environment_redirects_plain_http_requests_to_https()
    {
        await using var factory = new SecurityFactory(
            _fixture.ConnectionString,
            "Production",
            new Dictionary<string, string?>
            {
                ["Seed:AutoSeedAdmin"] = "false",
                ["Security:EnableTestApi"] = "false",
                ["AllowedHosts"] = ProductionAllowedHosts,
            });

        using var client = factory.CreateClient(new WebApplicationFactoryClientOptions
        {
            AllowAutoRedirect = false,
            BaseAddress = new Uri($"http://{ProductionAllowedHosts}"),
        });

        using var response = await client.GetAsync("/health");

        Assert.Equal(HttpStatusCode.TemporaryRedirect, response.StatusCode);
        Assert.NotNull(response.Headers.Location);
        Assert.Equal(Uri.UriSchemeHttps, response.Headers.Location!.Scheme);
    }

    [Fact]
    public async Task Production_environment_trusts_forwarded_https_and_sets_hsts_header()
    {
        await using var factory = new SecurityFactory(
            _fixture.ConnectionString,
            "Production",
            new Dictionary<string, string?>
            {
                ["Seed:AutoSeedAdmin"] = "false",
                ["Security:EnableTestApi"] = "false",
                ["AllowedHosts"] = ProductionAllowedHosts,
            });

        using var client = factory.CreateClient(new WebApplicationFactoryClientOptions
        {
            AllowAutoRedirect = false,
            BaseAddress = new Uri($"http://{ProductionAllowedHosts}"),
        });

        using var request = new HttpRequestMessage(HttpMethod.Get, "/health");
        request.Headers.TryAddWithoutValidation("X-Forwarded-Proto", "https");
        using var response = await client.SendAsync(request);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.True(response.Headers.TryGetValues("Strict-Transport-Security", out var values));
        Assert.Contains("max-age", values!.Single(), StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task Production_environment_starts_without_jwt_signing_key_when_allowed_hosts_are_configured()
    {
        await using var factory = new SecurityFactory(
            _fixture.ConnectionString,
            "Production",
            new Dictionary<string, string?>
            {
                ["Seed:AutoSeedAdmin"] = "false",
                ["Security:AllowUnsafeDefaultsInProduction"] = "false",
                ["AllowedHosts"] = ProductionAllowedHosts,
            });

        using var client = factory.CreateClient(new WebApplicationFactoryClientOptions
        {
            AllowAutoRedirect = false,
            BaseAddress = new Uri($"https://{ProductionAllowedHosts}"),
        });
        client.DefaultRequestHeaders.Add("X-Remodul-Surface", "web");

        using var response = await client.GetAsync("/health");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Fact]
    public async Task Production_environment_fails_fast_without_runtime_allowed_hosts()
    {
        await using var factory = new SecurityFactory(
            _fixture.ConnectionString,
            "Production",
            new Dictionary<string, string?>
            {
                ["Seed:AutoSeedAdmin"] = "false",
                ["Security:AllowUnsafeDefaultsInProduction"] = "false",
            });

        var exception = Assert.ThrowsAny<Exception>(() => factory.CreateClient());
        Assert.Contains("AllowedHosts", exception.ToString(), StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task Production_environment_accepts_cloud_run_like_host_requests_when_allowed_hosts_are_configured()
    {
        await using var factory = new SecurityFactory(
            _fixture.ConnectionString,
            "Production",
            new Dictionary<string, string?>
            {
                ["Seed:AutoSeedAdmin"] = "false",
                ["Security:EnableTestApi"] = "false",
                ["AllowedHosts"] = $"{ProductionAllowedHosts};localhost",
            });

        using var client = factory.CreateClient(new WebApplicationFactoryClientOptions
        {
            AllowAutoRedirect = false,
            BaseAddress = new Uri($"https://{ProductionAllowedHosts}"),
        });
        client.DefaultRequestHeaders.Add("X-Remodul-Surface", "web");

        using var health = await client.GetAsync("/health");
        Assert.Equal(HttpStatusCode.OK, health.StatusCode);

        using var login = await client.PostAsJsonAsync("/api/auth/login", new
        {
            login = $"nonexistent_{Guid.NewGuid():N}",
            password = "definitely-invalid-password",
        });

        Assert.Equal(HttpStatusCode.Unauthorized, login.StatusCode);
    }

    private sealed class SecurityFactory(
        string connectionString,
        string environment,
        IReadOnlyDictionary<string, string?> overrides) : WebApplicationFactory<Program>
    {
        private readonly string _connectionString = connectionString;
        private readonly string _environment = environment;
        private readonly IReadOnlyDictionary<string, string?> _overrides = overrides;

        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            builder.UseEnvironment(_environment);
            builder.UseSetting("ConnectionStrings:Default", _connectionString);

            foreach (var pair in _overrides)
            {
                builder.UseSetting(pair.Key, pair.Value);
            }

            builder.ConfigureAppConfiguration(config =>
            {
                var values = new Dictionary<string, string?>
                {
                    ["ConnectionStrings:Default"] = _connectionString,
                };

                foreach (var pair in _overrides)
                {
                    values[pair.Key] = pair.Value;
                }

                config.AddInMemoryCollection(values);
            });
        }
    }
}
