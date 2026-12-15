using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;

namespace Remodul.Api.IntegrationTests;

public sealed class ContractorCompanyProfileTests(PostgresDatabaseFixture fixture) : IClassFixture<PostgresDatabaseFixture>
{
    private readonly PostgresDatabaseFixture _fixture = fixture;

    [Fact]
    public async Task Contractor_can_read_update_upload_and_remove_company_profile_logo()
    {
        var suffix = Guid.NewGuid().ToString("N")[..8];
        var contractorLogin = $"contractor_company_{suffix}";

        var adminToken = await Login("admin", "admin");
        using var adminClient = CreateAuthedClient(adminToken);
        var contractor = await CreateAccount(adminClient, "Contractor", "Wykonawca Start", contractorLogin);

        var contractorToken = await Login(contractorLogin, contractor.GeneratedPassword);
        using var contractorClient = CreateAuthedClient(contractorToken);

        var initialProfile = await contractorClient.GetFromJsonAsync<CompanyProfileResponse>("/api/contractor/company-profile");
        Assert.NotNull(initialProfile);
        Assert.Equal("Wykonawca Start", initialProfile.CompanyName);
        Assert.False(initialProfile.HasLogo);
        Assert.Null(initialProfile.LogoDataUrl);
        Assert.Null(initialProfile.LogoUpdatedAtUtc);

        var updateResponse = await contractorClient.PutAsJsonAsync("/api/contractor/company-profile", new
        {
            companyName = "Remodul Studio Pro",
        });
        Assert.Equal(HttpStatusCode.OK, updateResponse.StatusCode);

        using (var multipart = new MultipartFormDataContent())
        using (var logoContent = new ByteArrayContent([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]))
        {
            logoContent.Headers.ContentType = new MediaTypeHeaderValue("image/png");
            multipart.Add(logoContent, "file", "logo.png");

            var uploadResponse = await contractorClient.PostAsync("/api/contractor/company-profile/logo", multipart);
            Assert.Equal(HttpStatusCode.OK, uploadResponse.StatusCode);
        }

        var profileWithLogo = await contractorClient.GetFromJsonAsync<CompanyProfileResponse>("/api/contractor/company-profile");
        Assert.NotNull(profileWithLogo);
        Assert.Equal("Remodul Studio Pro", profileWithLogo.CompanyName);
        Assert.True(profileWithLogo.HasLogo);
        Assert.StartsWith("data:image/png;base64,", profileWithLogo.LogoDataUrl);
        Assert.False(string.IsNullOrWhiteSpace(profileWithLogo.LogoUpdatedAtUtc));

        var deleteResponse = await contractorClient.DeleteAsync("/api/contractor/company-profile/logo");
        Assert.Equal(HttpStatusCode.NoContent, deleteResponse.StatusCode);

        var finalProfile = await contractorClient.GetFromJsonAsync<CompanyProfileResponse>("/api/contractor/company-profile");
        Assert.NotNull(finalProfile);
        Assert.Equal("Remodul Studio Pro", finalProfile.CompanyName);
        Assert.False(finalProfile.HasLogo);
        Assert.Null(finalProfile.LogoDataUrl);
        Assert.Null(finalProfile.LogoUpdatedAtUtc);
    }

    [Fact]
    public async Task Contractor_company_profile_logo_rejects_svg_upload()
    {
        var suffix = Guid.NewGuid().ToString("N")[..8];
        var contractorLogin = $"contractor_company_svg_{suffix}";

        var adminToken = await Login("admin", "admin");
        using var adminClient = CreateAuthedClient(adminToken);
        var contractor = await CreateAccount(adminClient, "Contractor", "Wykonawca SVG", contractorLogin);

        var contractorToken = await Login(contractorLogin, contractor.GeneratedPassword);
        using var contractorClient = CreateAuthedClient(contractorToken);

        using var multipart = new MultipartFormDataContent();
        using var logoContent = new ByteArrayContent("<svg xmlns=\"http://www.w3.org/2000/svg\"></svg>"u8.ToArray());
        logoContent.Headers.ContentType = new MediaTypeHeaderValue("image/svg+xml");
        multipart.Add(logoContent, "file", "logo.svg");

        var response = await contractorClient.PostAsync("/api/contractor/company-profile/logo", multipart);
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);

        var payload = await response.Content.ReadFromJsonAsync<ErrorCodeResponse>();
        Assert.NotNull(payload);
        Assert.Equal("INVALID_REQUEST", payload.Code);
    }

    [Fact]
    public async Task Contractor_orders_actors_cannot_access_company_profile()
    {
        var suffix = Guid.NewGuid().ToString("N")[..8];
        var contractorLogin = $"contractor_company_scope_{suffix}";
        var workerLogin = $"worker_company_scope_{suffix}";
        var subcontractorLogin = $"subcontractor_company_scope_{suffix}";

        var seedResponse = await _fixture.Client.PostAsJsonAsync("/api/test/seed", new
        {
            accounts = new object[]
            {
                new { companyName = "Wykonawca Scope", login = contractorLogin, password = "HASLO1", role = "Contractor", status = "Active" },
                new { companyName = "Wykonawca Scope", login = workerLogin, password = "HASLO2", role = "Contractor", status = "Active" },
                new { companyName = "Wykonawca Scope", login = subcontractorLogin, password = "HASLO3", role = "Contractor", status = "Active" },
            },
            ordersV2Profiles = new object[]
            {
                new { login = workerLogin, ordersRole = "Pracownik", tenantLogin = contractorLogin },
                new { login = subcontractorLogin, ordersRole = "Podwykonawca", tenantLogin = contractorLogin },
            },
        });
        Assert.Equal(HttpStatusCode.NoContent, seedResponse.StatusCode);

        foreach (var login in new[] { workerLogin, subcontractorLogin })
        {
            using var actorClient = CreateAuthedClient(await Login(login, login == workerLogin ? "HASLO2" : "HASLO3"));

            var getProfile = await actorClient.GetAsync("/api/contractor/company-profile");
            Assert.Equal(HttpStatusCode.Forbidden, getProfile.StatusCode);

            var updateProfile = await actorClient.PutAsJsonAsync("/api/contractor/company-profile", new
            {
                companyName = "Nie wolno",
            });
            Assert.Equal(HttpStatusCode.Forbidden, updateProfile.StatusCode);
        }
    }

    private async Task<HttpClient> Login(string login, string password)
    {
        var session = await _fixture.Factory.LoginAsCookieSession(login, password);
        return session.Client;
    }

    private static HttpClient CreateAuthedClient(HttpClient client) => client;

    private static async Task<CreateAccountResponse> CreateAccount(HttpClient adminClient, string role, string companyName, string login)
    {
        var response = await adminClient.PostAsJsonAsync("/api/admin/accounts", new { role, companyName, login });
        response.EnsureSuccessStatusCode();

        var payload = await response.Content.ReadFromJsonAsync<CreateAccountResponse>();
        Assert.NotNull(payload);
        return payload;
    }

    private sealed record CreateAccountResponse(Guid AccountId, string GeneratedPassword);
    private sealed record CompanyProfileResponse(string CompanyName, bool HasLogo, string? LogoDataUrl, string? LogoUpdatedAtUtc);
    private sealed record ErrorCodeResponse(string Code);
}
