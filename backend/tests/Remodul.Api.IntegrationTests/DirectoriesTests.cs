using System.Net;
using System.Net.Http.Json;

namespace Remodul.Api.IntegrationTests;

public sealed class DirectoriesTests(PostgresDatabaseFixture fixture) : IClassFixture<PostgresDatabaseFixture>
{
    private readonly PostgresDatabaseFixture _fixture = fixture;

    [Fact]
    public async Task Legacy_client_buildings_endpoint_returns_not_found()
    {
        var suffix = Guid.NewGuid().ToString("N")[..8];
        using var adminClient = await LoginAsAdmin();
        var client = await CreateAccount(adminClient, "Client", "Klient Legacy", $"klient_legacy_{suffix}");
        using var clientApi = await Login($"klient_legacy_{suffix}", client.GeneratedPassword);

        var getResponse = await clientApi.GetAsync("/api/client/buildings");
        var postResponse = await clientApi.PostAsJsonAsync("/api/client/buildings", new
        {
            title = "Legacy building",
            address = "Legacy address",
            city = "Warszawa",
            internalNumber = "LEG-1",
            franchiseeFirstName = "Jan",
            franchiseeLastName = "Nowak",
            franchiseePhone = "+48 500 000 001",
            partnerFirstName = "Anna",
            partnerLastName = "Kowalska",
            partnerPhone = "+48 500 000 002",
        });

        Assert.Equal(HttpStatusCode.NotFound, getResponse.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, postResponse.StatusCode);
    }

    [Fact]
    public async Task Coordinator_can_create_foreman_and_list_only_tenant_items()
    {
        var suffix = Guid.NewGuid().ToString("N")[..8];
        var contractor1Login = $"wykonawca_a_{suffix}";
        var contractor2Login = $"wykonawca_b_{suffix}";
        var coordinator1Login = $"koordynator_a_{suffix}";
        var coordinator2Login = $"koordynator_b_{suffix}";

        var seedResponse = await _fixture.Client.PostAsJsonAsync("/api/test/seed", new
        {
            accounts = new object[]
            {
                new { companyName = "Wykonawca A", login = contractor1Login, password = "HASLO1", role = "Contractor", status = "Active" },
                new { companyName = "Wykonawca B", login = contractor2Login, password = "HASLO2", role = "Contractor", status = "Active" },
                new { companyName = "Wykonawca A", login = coordinator1Login, password = "HASLO3", role = "Contractor", status = "Active" },
                new { companyName = "Wykonawca B", login = coordinator2Login, password = "HASLO4", role = "Contractor", status = "Active" },
            },
            ordersV2Profiles = new object[]
            {
                new { login = coordinator1Login, ordersRole = "Koordynator", tenantLogin = contractor1Login },
                new { login = coordinator2Login, ordersRole = "Koordynator", tenantLogin = contractor2Login },
            },
        });
        Assert.Equal(HttpStatusCode.NoContent, seedResponse.StatusCode);

        using var coordinator1Api = CreateAuthedClient(await Login(coordinator1Login, "HASLO3"));
        using var coordinator2Api = CreateAuthedClient(await Login(coordinator2Login, "HASLO4"));

        var create1 = await coordinator1Api.PostAsJsonAsync("/api/contractor/foremen", new
        {
            firstName = "Jan",
            lastName = "Kowalski",
            phone = "+48 600 100 200",
        });
        Assert.Equal(HttpStatusCode.OK, create1.StatusCode);

        var create2 = await coordinator2Api.PostAsJsonAsync("/api/contractor/foremen", new
        {
            firstName = "Adam",
            lastName = "Nowak",
            phone = "+48 600 100 201",
        });
        Assert.Equal(HttpStatusCode.OK, create2.StatusCode);

        var list1 = await (await coordinator1Api.GetAsync("/api/contractor/foremen")).Content.ReadFromJsonAsync<List<ForemanListItemResponse>>();
        Assert.NotNull(list1);
        var only1 = Assert.Single(list1);
        Assert.Equal("Jan Kowalski", only1.FullName);

        var list2 = await (await coordinator2Api.GetAsync("/api/contractor/foremen")).Content.ReadFromJsonAsync<List<ForemanListItemResponse>>();
        Assert.NotNull(list2);
        var only2 = Assert.Single(list2);
        Assert.Equal("Adam Nowak", only2.FullName);
    }

    [Fact]
    public async Task Contractor_foremen_endpoint_is_forbidden_for_non_coordinator_contractor_actors()
    {
        var suffix = Guid.NewGuid().ToString("N")[..8];
        var contractorLogin = $"wykonawca_scope_{suffix}";
        var workerLogin = $"worker_foremen_scope_{suffix}";
        var subcontractorLogin = $"subcontractor_foremen_scope_{suffix}";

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

        foreach (var (login, password) in new[]
                 {
                     (contractorLogin, "HASLO1"),
                     (workerLogin, "HASLO2"),
                     (subcontractorLogin, "HASLO3"),
                 })
        {
            using var actorClient = CreateAuthedClient(await Login(login, password));

            var list = await actorClient.GetAsync("/api/contractor/foremen");
            Assert.Equal(HttpStatusCode.Forbidden, list.StatusCode);

            var create = await actorClient.PostAsJsonAsync("/api/contractor/foremen", new
            {
                firstName = "Nie",
                lastName = "Wolno",
                phone = "+48 600 100 202",
            });
            Assert.Equal(HttpStatusCode.Forbidden, create.StatusCode);
        }
    }

    [Fact]
    public async Task Foreman_availability_marks_unavailable_for_booked_day_and_available_for_another_day()
    {
        var suffix = Guid.NewGuid().ToString("N")[..8];
        var contractorLogin = $"wykonawca_{suffix}";
        var coordinatorLogin = $"koordynator_{suffix}";

        var seedResponse = await _fixture.Client.PostAsJsonAsync("/api/test/seed", new
        {
            accounts = new[]
            {
                new
                {
                    companyName = "Wykonawca XYZ",
                    login = contractorLogin,
                    password = "HASLO2",
                    role = "Contractor",
                    status = "Active",
                },
                new
                {
                    companyName = "Wykonawca XYZ",
                    login = coordinatorLogin,
                    password = "HASLO3",
                    role = "Contractor",
                    status = "Active",
                },
            },
            ordersV2Profiles = new[]
            {
                new { login = coordinatorLogin, ordersRole = "Koordynator", tenantLogin = contractorLogin },
            },
            foremen = new[]
            {
                new { contractorLogin, firstName = "Jan", lastName = "Kowalski", phone = "+48 600 100 200", reference = "jan" },
                new { contractorLogin, firstName = "Adam", lastName = "Nowak", phone = "+48 600 100 201", reference = "adam" },
            },
            foremanBookings = new[]
            {
                new { foremanReference = "adam", date = "2026-02-23" },
            },
        });
        Assert.Equal(HttpStatusCode.NoContent, seedResponse.StatusCode);

        var coordinatorToken = await Login(coordinatorLogin, "HASLO3");
        using var coordinatorApi = CreateAuthedClient(coordinatorToken);

        var d1 = await (await coordinatorApi.GetAsync("/api/contractor/foremen/availability?date=2026-02-23"))
            .Content.ReadFromJsonAsync<List<ForemanAvailabilityResponse>>();
        Assert.NotNull(d1);

        var janD1 = Assert.Single(d1, x => x.FullName == "Jan Kowalski");
        var adamD1 = Assert.Single(d1, x => x.FullName == "Adam Nowak");
        Assert.True(janD1.Selectable);
        Assert.False(adamD1.Selectable);

        var d2 = await (await coordinatorApi.GetAsync("/api/contractor/foremen/availability?date=2026-02-24"))
            .Content.ReadFromJsonAsync<List<ForemanAvailabilityResponse>>();
        Assert.NotNull(d2);

        var adamD2 = Assert.Single(d2, x => x.FullName == "Adam Nowak");
        Assert.True(adamD2.Selectable);
    }

    private async Task<HttpClient> LoginAsAdmin() => await Login("admin", "admin");

    private async Task<HttpClient> Login(string login, string password)
    {
        var session = await _fixture.Factory.LoginAsCookieSession(login, password);
        return session.Client;
    }

    private static HttpClient CreateAuthedClient(HttpClient client) => client;

    private static async Task<CreateAccountResponse> CreateAccount(HttpClient adminClient, string role, string companyName, string login)
    {
        var createResponse = await adminClient.PostAsJsonAsync("/api/admin/accounts", new { role, companyName, login });
        createResponse.EnsureSuccessStatusCode();

        var created = await createResponse.Content.ReadFromJsonAsync<CreateAccountResponse>();
        Assert.NotNull(created);
        return created;
    }

    private sealed record CreateAccountResponse(Guid AccountId, string GeneratedPassword);

    private sealed record ForemanListItemResponse(Guid ForemanId, string FirstName, string LastName, string Phone, string FullName);
    private sealed record ForemanAvailabilityResponse(Guid ForemanId, string FullName, bool Selectable);
}
