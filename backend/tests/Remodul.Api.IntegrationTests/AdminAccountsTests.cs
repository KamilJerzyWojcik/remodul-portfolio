using System.Net;
using System.Net.Http.Json;

namespace Remodul.Api.IntegrationTests;

public sealed class AdminAccountsTests(PostgresDatabaseFixture fixture) : IClassFixture<PostgresDatabaseFixture>
{
    private readonly PostgresDatabaseFixture _fixture = fixture;

    [Fact]
    public async Task Admin_can_create_account_and_user_can_login_with_generated_password()
    {
        var suffix = Guid.NewGuid().ToString("N")[..8];
        var login = $"klient_{suffix}";

        var adminToken = await LoginAsAdmin();
        using var adminClient = CreateAuthedClient(adminToken);

        var createResponse = await adminClient.PostAsJsonAsync("/api/admin/accounts", new
        {
            role = "Client",
            companyName = "Klient ABC",
            login,
        });

        Assert.Equal(HttpStatusCode.OK, createResponse.StatusCode);

        var created = await createResponse.Content.ReadFromJsonAsync<CreateAccountResponse>();
        Assert.NotNull(created);
        Assert.NotEqual(Guid.Empty, created.AccountId);
        Assert.False(string.IsNullOrWhiteSpace(created.GeneratedPassword));

        var loginResponse = await _fixture.Client.PostAsJsonAsync("/api/auth/login", new
        {
            login,
            password = created.GeneratedPassword,
        });

        Assert.Equal(HttpStatusCode.OK, loginResponse.StatusCode);
    }

    [Fact]
    public async Task Admin_can_list_accounts()
    {
        var suffix = Guid.NewGuid().ToString("N")[..8];
        var clientLogin = $"klient_{suffix}";
        var contractorLogin = $"wykonawca_{suffix}";

        var adminToken = await LoginAsAdmin();
        using var adminClient = CreateAuthedClient(adminToken);

        await adminClient.PostAsJsonAsync("/api/admin/accounts", new { role = "Client", companyName = "Klient ABC", login = clientLogin });
        await adminClient.PostAsJsonAsync("/api/admin/accounts", new { role = "Contractor", companyName = "Wykonawca XYZ", login = contractorLogin });

        var listResponse = await adminClient.GetAsync("/api/admin/accounts");

        Assert.Equal(HttpStatusCode.OK, listResponse.StatusCode);

        var list = await listResponse.Content.ReadFromJsonAsync<List<AccountListItemResponse>>();
        Assert.NotNull(list);
        Assert.Contains(list, x => x.Login == clientLogin);
        Assert.Contains(list, x => x.Login == contractorLogin);
        Assert.DoesNotContain(list, x => x.Role == "Admin");
    }

    [Fact]
    public async Task Admin_can_reset_password_and_old_password_stops_working()
    {
        var suffix = Guid.NewGuid().ToString("N")[..8];
        var login = $"klient_{suffix}";

        var adminToken = await LoginAsAdmin();
        using var adminClient = CreateAuthedClient(adminToken);

        var created = await (await adminClient.PostAsJsonAsync("/api/admin/accounts", new
        {
            role = "Client",
            companyName = "Klient ABC",
            login,
        })).Content.ReadFromJsonAsync<CreateAccountResponse>();

        Assert.NotNull(created);

        var resetResponse = await adminClient.PostAsync($"/api/admin/accounts/{created.AccountId}/reset-password", content: null);
        Assert.Equal(HttpStatusCode.OK, resetResponse.StatusCode);

        var reset = await resetResponse.Content.ReadFromJsonAsync<ResetPasswordResponse>();
        Assert.NotNull(reset);

        var oldLogin = await _fixture.Client.PostAsJsonAsync("/api/auth/login", new { login, password = created.GeneratedPassword });
        Assert.Equal(HttpStatusCode.Unauthorized, oldLogin.StatusCode);

        var newLogin = await _fixture.Client.PostAsJsonAsync("/api/auth/login", new { login, password = reset.GeneratedPassword });
        Assert.Equal(HttpStatusCode.OK, newLogin.StatusCode);
    }

    [Fact]
    public async Task Admin_reset_password_revokes_existing_browser_session()
    {
        var suffix = Guid.NewGuid().ToString("N")[..8];
        var login = $"klient_{suffix}";

        var adminToken = await LoginAsAdmin();
        using var adminClient = CreateAuthedClient(adminToken);

        var created = await (await adminClient.PostAsJsonAsync("/api/admin/accounts", new
        {
            role = "Client",
            companyName = "Klient ABC",
            login,
        })).Content.ReadFromJsonAsync<CreateAccountResponse>();

        Assert.NotNull(created);

        using var userSession = await _fixture.Factory.LoginAsCookieSession(login, created.GeneratedPassword);
        var meBeforeReset = await userSession.Client.GetAsync("/api/auth/me");
        Assert.Equal(HttpStatusCode.OK, meBeforeReset.StatusCode);

        var resetResponse = await adminClient.PostAsync($"/api/admin/accounts/{created.AccountId}/reset-password", content: null);
        Assert.Equal(HttpStatusCode.OK, resetResponse.StatusCode);

        var meAfterReset = await userSession.Client.GetAsync("/api/auth/me");
        Assert.Equal(HttpStatusCode.Unauthorized, meAfterReset.StatusCode);
    }

    [Fact]
    public async Task Admin_can_deactivate_account_and_login_is_blocked()
    {
        var suffix = Guid.NewGuid().ToString("N")[..8];
        var login = $"wykonawca_{suffix}";

        var adminToken = await LoginAsAdmin();
        using var adminClient = CreateAuthedClient(adminToken);

        var created = await (await adminClient.PostAsJsonAsync("/api/admin/accounts", new
        {
            role = "Contractor",
            companyName = "Wykonawca XYZ",
            login,
        })).Content.ReadFromJsonAsync<CreateAccountResponse>();

        Assert.NotNull(created);

        var deactivateResponse = await adminClient.PostAsync($"/api/admin/accounts/{created.AccountId}/deactivate", content: null);
        Assert.Equal(HttpStatusCode.NoContent, deactivateResponse.StatusCode);

        var loginResponse = await _fixture.Client.PostAsJsonAsync("/api/auth/login", new
        {
            login,
            password = created.GeneratedPassword,
        });

        Assert.Equal(HttpStatusCode.Unauthorized, loginResponse.StatusCode);
    }

    [Fact]
    public async Task Create_account_returns_409_when_login_is_taken()
    {
        var suffix = Guid.NewGuid().ToString("N")[..8];
        var login = $"dup_{suffix}";

        var adminToken = await LoginAsAdmin();
        using var adminClient = CreateAuthedClient(adminToken);

        var r1 = await adminClient.PostAsJsonAsync("/api/admin/accounts", new { role = "Client", companyName = "A", login });
        Assert.Equal(HttpStatusCode.OK, r1.StatusCode);

        var r2 = await adminClient.PostAsJsonAsync("/api/admin/accounts", new { role = "Client", companyName = "B", login });
        Assert.Equal(HttpStatusCode.Conflict, r2.StatusCode);

        var payload = await r2.Content.ReadFromJsonAsync<ErrorCodeResponse>();
        Assert.NotNull(payload);
        Assert.Equal("LOGIN_ALREADY_EXISTS", payload.Code);
    }

    [Fact]
    public async Task Create_account_returns_400_for_invalid_role()
    {
        var adminToken = await LoginAsAdmin();
        using var adminClient = CreateAuthedClient(adminToken);

        var response = await adminClient.PostAsJsonAsync("/api/admin/accounts", new
        {
            role = "Unknown",
            companyName = "X",
            login = $"invalid_role_{Guid.NewGuid():N}",
        });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<ErrorCodeResponse>();
        Assert.NotNull(payload);
        Assert.Equal("INVALID_ROLE", payload.Code);
    }

    [Fact]
    public async Task Create_account_returns_400_for_invalid_request()
    {
        var adminToken = await LoginAsAdmin();
        using var adminClient = CreateAuthedClient(adminToken);

        var response = await adminClient.PostAsJsonAsync("/api/admin/accounts", new
        {
            role = "Client",
            companyName = "",
            login = $"invalid_request_{Guid.NewGuid():N}",
        });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<ErrorCodeResponse>();
        Assert.NotNull(payload);
        Assert.Equal("VALIDATION_REQUIRED_FIELD", payload.Code);
    }

    [Fact]
    public async Task Reset_password_returns_404_for_unknown_account()
    {
        var adminToken = await LoginAsAdmin();
        using var adminClient = CreateAuthedClient(adminToken);

        var response = await adminClient.PostAsync($"/api/admin/accounts/{Guid.NewGuid()}/reset-password", content: null);

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<ErrorCodeResponse>();
        Assert.NotNull(payload);
        Assert.Equal("ACCOUNT_NOT_FOUND", payload.Code);
    }

    [Fact]
    public async Task Reset_password_returns_400_for_admin_account()
    {
        using var admin = await _fixture.Factory.LoginAsCookieSession("admin", "admin");
        var adminClient = admin.Client;
        var response = await adminClient.PostAsync($"/api/admin/accounts/{admin.AccountId}/reset-password", content: null);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<ErrorCodeResponse>();
        Assert.NotNull(payload);
        Assert.Equal("CANNOT_RESET_ADMIN", payload.Code);
    }

    [Fact]
    public async Task Deactivate_returns_404_for_unknown_account()
    {
        var adminToken = await LoginAsAdmin();
        using var adminClient = CreateAuthedClient(adminToken);

        var response = await adminClient.PostAsync($"/api/admin/accounts/{Guid.NewGuid()}/deactivate", content: null);

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<ErrorCodeResponse>();
        Assert.NotNull(payload);
        Assert.Equal("ACCOUNT_NOT_FOUND", payload.Code);
    }

    [Fact]
    public async Task Deactivate_returns_400_for_admin_account()
    {
        using var admin = await _fixture.Factory.LoginAsCookieSession("admin", "admin");
        var adminClient = admin.Client;
        var response = await adminClient.PostAsync($"/api/admin/accounts/{admin.AccountId}/deactivate", content: null);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<ErrorCodeResponse>();
        Assert.NotNull(payload);
        Assert.Equal("CANNOT_DEACTIVATE_ADMIN", payload.Code);
    }

    private async Task<HttpClient> LoginAsAdmin()
        => await Login("admin", "admin");

    private async Task<HttpClient> Login(string login, string password)
    {
        var session = await _fixture.Factory.LoginAsCookieSession(login, password);
        return session.Client;
    }

    private static HttpClient CreateAuthedClient(HttpClient client) => client;

    private sealed record CreateAccountResponse(Guid AccountId, string GeneratedPassword);
    private sealed record ResetPasswordResponse(string GeneratedPassword);
    private sealed record AccountListItemResponse(Guid AccountId, string CompanyName, string Login, string Role, string Status);
    private sealed record ErrorCodeResponse(string Code);
}
