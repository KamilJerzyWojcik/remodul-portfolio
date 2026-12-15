using System.Net;
using System.Net.Http.Json;

namespace Remodul.Api.IntegrationTests;

public sealed class NonOrdersAuthorizationMatrixTests(PostgresDatabaseFixture fixture) : IClassFixture<PostgresDatabaseFixture>
{
    private readonly PostgresDatabaseFixture _fixture = fixture;

    [Theory]
    [InlineData("GET", "/api/auth/me")]
    [InlineData("GET", "/api/admin/accounts")]
    [InlineData("GET", "/api/client/partnerships")]
    [InlineData("GET", "/api/contractor/foremen")]
    [InlineData("GET", "/api/dashboard/events")]
    [InlineData("GET", "/api/contracts/00000000-0000-0000-0000-000000000001")]
    [InlineData("POST", "/api/admin/accounts")]
    [InlineData("POST", "/api/contractor/foremen")]
    public async Task Protected_endpoints_require_authentication(string method, string path)
    {
        using var request = CreateRequest(method, path);
        using var response = await _fixture.Client.SendAsync(request);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task Admin_endpoints_are_forbidden_for_company_roles()
    {
        var (clientToken, _) = await PrepareClientAndContractorTokens();
        using var client = CreateAuthedClient(clientToken);

        var response = await client.GetAsync("/api/admin/accounts");

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    [Fact]
    public async Task Client_endpoints_are_forbidden_for_contractor()
    {
        var (_, contractorToken) = await PrepareClientAndContractorTokens();
        using var contractor = CreateAuthedClient(contractorToken);

        var response = await contractor.GetAsync("/api/client/partnerships");

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    [Fact]
    public async Task Contractor_endpoints_are_forbidden_for_client()
    {
        var (clientToken, _) = await PrepareClientAndContractorTokens();
        using var client = CreateAuthedClient(clientToken);

        var response = await client.GetAsync("/api/contractor/foremen");

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    [Fact]
    public async Task Contracts_and_dashboard_endpoints_are_forbidden_for_admin()
    {
        var adminToken = await Login("admin", "admin");
        using var admin = CreateAuthedClient(adminToken);

        var contractResponse = await admin.GetAsync("/api/contracts/00000000-0000-0000-0000-000000000001");
        var dashboardResponse = await admin.GetAsync("/api/dashboard/events");

        Assert.Equal(HttpStatusCode.Forbidden, contractResponse.StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, dashboardResponse.StatusCode);
    }

    private static HttpRequestMessage CreateRequest(string method, string path)
    {
        var request = new HttpRequestMessage(new HttpMethod(method), path);

        if (method == "POST" && path == "/api/admin/accounts")
        {
            request.Content = JsonContent.Create(new { role = "Client", companyName = "X", login = $"x_{Guid.NewGuid():N}" });
        }
        else if (method == "POST" && path == "/api/contractor/foremen")
        {
            request.Content = JsonContent.Create(new { firstName = "Jan", lastName = "Kowalski", phone = "111" });
        }

        return request;
    }

    private async Task<(HttpClient Client, HttpClient Contractor)> PrepareClientAndContractorTokens()
    {
        var suffix = Guid.NewGuid().ToString("N")[..8];
        var clientLogin = $"auth_client_{suffix}";
        var contractorLogin = $"auth_contractor_{suffix}";
        const string password = "Pass123!";

        var seed = await _fixture.Client.PostAsJsonAsync("/api/test/seed", new
        {
            accounts = new[]
            {
                new { companyName = "Client", login = clientLogin, password, role = "Client", status = "Active" },
                new { companyName = "Contractor", login = contractorLogin, password, role = "Contractor", status = "Active" },
            },
        });
        Assert.Equal(HttpStatusCode.NoContent, seed.StatusCode);

        var client = await Login(clientLogin, password);
        var contractor = await Login(contractorLogin, password);

        return (client, contractor);
    }

    private async Task<HttpClient> Login(string login, string password)
    {
        var session = await _fixture.Factory.LoginAsCookieSession(login, password);
        return session.Client;
    }

    private static HttpClient CreateAuthedClient(HttpClient client) => client;
}
