using System.Net;

namespace Remodul.Api.IntegrationTests;

public sealed class HealthTests(PostgresDatabaseFixture fixture) : IClassFixture<PostgresDatabaseFixture>
{
    private readonly PostgresDatabaseFixture _fixture = fixture;

    [Fact]
    public async Task Get_health_returns_200()
    {
        using var response = await _fixture.Client.GetAsync("/health");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Fact]
    public async Task Get_health_includes_no_sniff_header()
    {
        using var response = await _fixture.Client.GetAsync("/health");

        Assert.True(response.Headers.TryGetValues("X-Content-Type-Options", out var values));
        Assert.Contains("nosniff", values);
    }
}
