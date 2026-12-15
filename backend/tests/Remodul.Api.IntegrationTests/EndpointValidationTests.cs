using System.Net;
using System.Net.Http.Json;

namespace Remodul.Api.IntegrationTests;

public sealed class EndpointValidationTests(PostgresDatabaseFixture fixture) : IClassFixture<PostgresDatabaseFixture>
{
    private readonly PostgresDatabaseFixture _fixture = fixture;

    [Fact]
    public async Task Login_returns_field_errors_for_whitespace_credentials()
    {
        var response = await _fixture.Client.PostAsJsonAsync("/api/auth/login", new
        {
            login = "   ",
            password = "   ",
        });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("VALIDATION_REQUIRED_FIELD", payload.Code);
        Assert.Contains(payload.FieldErrors, x => x.Field == "login");
        Assert.Contains(payload.FieldErrors, x => x.Field == "password");
    }

    [Fact]
    public async Task Create_account_returns_field_errors_for_invalid_login_and_too_long_company_name()
    {
        var adminToken = await LoginAsAdmin();
        using var adminClient = CreateAuthedClient(adminToken);

        var response = await adminClient.PostAsJsonAsync("/api/admin/accounts", new
        {
            role = "Client",
            companyName = new string('A', 201),
            login = "bad login with spaces",
        });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("VALIDATION_REQUIRED_FIELD", payload.Code);
        Assert.Contains(payload.FieldErrors, x => x.Field == "companyName");
        Assert.Contains(payload.FieldErrors, x => x.Field == "login");
    }

    [Fact]
    public async Task Create_account_normalizes_login_before_duplicate_check()
    {
        var adminToken = await LoginAsAdmin();
        using var adminClient = CreateAuthedClient(adminToken);
        var login = $"Client_{Guid.NewGuid():N}";

        var firstResponse = await adminClient.PostAsJsonAsync("/api/admin/accounts", new
        {
            role = "Client",
            companyName = "Klient A",
            login = $"  {login}  ",
        });
        Assert.Equal(HttpStatusCode.OK, firstResponse.StatusCode);

        var secondResponse = await adminClient.PostAsJsonAsync("/api/admin/accounts", new
        {
            role = "Client",
            companyName = "Klient B",
            login = login.ToLowerInvariant(),
        });

        Assert.Equal(HttpStatusCode.Conflict, secondResponse.StatusCode);
        var payload = await secondResponse.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("LOGIN_ALREADY_EXISTS", payload.Code);
    }

    [Fact]
    public async Task Contractor_foreman_returns_field_errors_for_invalid_phone_and_too_long_name()
    {
        var contractorToken = await CreateAndLoginContractorCoordinator();
        using var contractor = CreateAuthedClient(contractorToken);

        var response = await contractor.PostAsJsonAsync("/api/contractor/foremen", new
        {
            firstName = new string('J', 121),
            lastName = "Nowak",
            phone = "invalid-phone",
        });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("VALIDATION_REQUIRED_FIELD", payload.Code);
        Assert.Contains(payload.FieldErrors, x => x.Field == "firstName");
        Assert.Contains(payload.FieldErrors, x => x.Field == "phone");
    }

    private async Task<HttpClient> LoginAsAdmin() => await Login("admin", "admin");

    private async Task<HttpClient> CreateAndLoginContractorCoordinator()
    {
        var suffix = Guid.NewGuid().ToString("N")[..8];
        var contractorLogin = $"contractor_validation_{suffix}";
        var coordinatorLogin = $"coordinator_validation_{suffix}";

        var seedResponse = await _fixture.Client.PostAsJsonAsync("/api/test/seed", new
        {
            accounts = new object[]
            {
                new { companyName = "Contractor Company", login = contractorLogin, password = "HASLO1", role = "Contractor", status = "Active" },
                new { companyName = "Contractor Company", login = coordinatorLogin, password = "HASLO2", role = "Contractor", status = "Active" },
            },
            ordersV2Profiles = new object[]
            {
                new { login = coordinatorLogin, ordersRole = "Koordynator", tenantLogin = contractorLogin },
            },
        });
        Assert.Equal(HttpStatusCode.NoContent, seedResponse.StatusCode);

        return await Login(coordinatorLogin, "HASLO2");
    }

    private async Task<HttpClient> Login(string login, string password)
    {
        var session = await _fixture.Factory.LoginAsCookieSession(login, password);
        return session.Client;
    }

    private static HttpClient CreateAuthedClient(HttpClient client) => client;

    private sealed record ApiErrorResponse(string Code, List<ApiFieldErrorResponse> FieldErrors);
    private sealed record ApiFieldErrorResponse(string Field, string Message);
}
