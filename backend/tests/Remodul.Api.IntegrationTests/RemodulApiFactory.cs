using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace Remodul.Api.IntegrationTests;

public sealed class RemodulApiFactory(
    string connectionString,
    string environmentName = "Test",
    IReadOnlyDictionary<string, string?>? additionalSettings = null) : WebApplicationFactory<Program>
{
    private readonly string _connectionString = connectionString;
    private readonly string _environmentName = environmentName;
    private readonly IReadOnlyDictionary<string, string?> _additionalSettings = additionalSettings ?? new Dictionary<string, string?>();
    public AdjustableTimeProvider TimeProvider { get; } = new();

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment(_environmentName);

        builder.ConfigureAppConfiguration(config =>
        {
            var settings = new Dictionary<string, string?>
            {
                ["ConnectionStrings:Default"] = _connectionString,
                ["Seed:AdminPassword"] = "admin", // Isolated integration-test accounts only.
                ["Notifications:WebPush:DispatchBatchSize"] = "10",
                ["Notifications:WebPush:PublicKey"] = "BNc7testpublickey-xfG3e8r0Wn6bDk0uQm6i8QW3V2I9c7xqZ-3-v0O5y1A",
                ["Notifications:WebPush:PrivateKey"] = "test-private-key-not-used-in-test-environment",
                ["Notifications:WebPush:Subject"] = "mailto:test@remodul.local",
                ["Notifications:WebPush:AllowedEndpointHosts:0"] = "push.example.test",
            };
            foreach (var (key, value) in _additionalSettings)
            {
                settings[key] = value;
            }

            config.AddInMemoryCollection(settings);
        });

        builder.ConfigureServices(services =>
        {
            services.RemoveAll<TimeProvider>();
            services.AddSingleton(TimeProvider);
            services.AddSingleton<TimeProvider>(TimeProvider);
        });
    }
}

public sealed class AdjustableTimeProvider : TimeProvider
{
    private DateTimeOffset? _utcNow;

    public void SetUtcNow(DateTimeOffset? utcNow)
    {
        _utcNow = utcNow;
    }

    public override DateTimeOffset GetUtcNow()
        => _utcNow ?? TimeProvider.System.GetUtcNow();
}
