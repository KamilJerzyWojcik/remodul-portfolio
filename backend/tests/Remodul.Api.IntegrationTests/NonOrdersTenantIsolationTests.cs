using System.Net;
using System.Net.Http.Json;

namespace Remodul.Api.IntegrationTests;

public sealed class NonOrdersTenantIsolationTests(PostgresDatabaseFixture fixture) : IClassFixture<PostgresDatabaseFixture>
{
    private readonly PostgresDatabaseFixture _fixture = fixture;

    [Fact]
    public async Task Dashboard_events_are_visible_only_for_target_account()
    {
        var prepared = await PrepareContract();

        var contractorAEvents = await (await prepared.ContractorAClient.GetAsync("/api/dashboard/events"))
            .Content.ReadFromJsonAsync<List<DashboardEventResponse>>();
        Assert.NotNull(contractorAEvents);
        Assert.Contains(contractorAEvents, x => x.EventType == "ContractNeedsAcceptance");

        var contractorBEvents = await (await prepared.ContractorBClient.GetAsync("/api/dashboard/events"))
            .Content.ReadFromJsonAsync<List<DashboardEventResponse>>();
        Assert.NotNull(contractorBEvents);
        Assert.DoesNotContain(contractorBEvents, x => x.EventType == "ContractNeedsAcceptance");

        var clientBEvents = await (await prepared.ClientBClient.GetAsync("/api/dashboard/events"))
            .Content.ReadFromJsonAsync<List<DashboardEventResponse>>();
        Assert.NotNull(clientBEvents);
        Assert.DoesNotContain(clientBEvents, x => x.EventType == "ContractNeedsAcceptance");
    }

    [Fact]
    public async Task Contract_read_endpoints_deny_outside_companies()
    {
        var prepared = await PrepareContract();

        var outsiderContractRead = await prepared.ContractorBClient.GetAsync($"/api/contracts/{prepared.ContractId}");
        Assert.Equal(HttpStatusCode.Forbidden, outsiderContractRead.StatusCode);
        var outsiderContractPayload = await outsiderContractRead.Content.ReadFromJsonAsync<ErrorCodeResponse>();
        Assert.NotNull(outsiderContractPayload);
        Assert.Equal("NOT_AUTHORIZED", outsiderContractPayload.Code);

        var outsiderHistoryRead = await prepared.ClientBClient.GetAsync($"/api/contracts/{prepared.ContractId}/history");
        Assert.Equal(HttpStatusCode.Forbidden, outsiderHistoryRead.StatusCode);
        var outsiderHistoryPayload = await outsiderHistoryRead.Content.ReadFromJsonAsync<ErrorCodeResponse>();
        Assert.NotNull(outsiderHistoryPayload);
        Assert.Equal("NOT_AUTHORIZED", outsiderHistoryPayload.Code);
    }

    private async Task<PreparedContract> PrepareContract()
    {
        var suffix = Guid.NewGuid().ToString("N")[..8];
        var adminToken = await Login("admin", "admin");
        using var admin = CreateAuthedClient(adminToken);

        var clientA = await CreateAccount(admin, "Client", "Client A", $"tenant_client_a_{suffix}");
        var clientB = await CreateAccount(admin, "Client", "Client B", $"tenant_client_b_{suffix}");
        var contractorA = await CreateAccount(admin, "Contractor", "Contractor A", $"tenant_contractor_a_{suffix}");
        var contractorB = await CreateAccount(admin, "Contractor", "Contractor B", $"tenant_contractor_b_{suffix}");

        var partnershipId = await CreatePartnership(admin, clientA.AccountId, contractorA.AccountId);

        var clientAToken = await Login(clientA.Login, clientA.GeneratedPassword);
        var clientBToken = await Login(clientB.Login, clientB.GeneratedPassword);
        var contractorAToken = await Login(contractorA.Login, contractorA.GeneratedPassword);
        var contractorBToken = await Login(contractorB.Login, contractorB.GeneratedPassword);

        var clientAClient = CreateAuthedClient(clientAToken);
        var clientBClient = CreateAuthedClient(clientBToken);
        var contractorAClient = CreateAuthedClient(contractorAToken);
        var contractorBClient = CreateAuthedClient(contractorBToken);

        var contractCreate = await clientAClient.PostAsJsonAsync($"/api/client/partnerships/{partnershipId}/contracts/demolition", new
        {
            templateDayOfWeek = 1,
            arrivalFrom = "07:00",
            arrivalTo = "08:00",
            leadTimeDays = 7,
        });
        contractCreate.EnsureSuccessStatusCode();

        var contract = await contractCreate.Content.ReadFromJsonAsync<CreateContractResponse>();
        Assert.NotNull(contract);

        var send = await clientAClient.PostAsync($"/api/contracts/{contract.ContractId}/send", content: null);
        Assert.Equal(HttpStatusCode.NoContent, send.StatusCode);

        return new PreparedContract(
            ContractId: contract.ContractId,
            ClientBClient: clientBClient,
            ContractorAClient: contractorAClient,
            ContractorBClient: contractorBClient);
    }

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
        return created with { Login = login };
    }

    private static async Task<Guid> CreatePartnership(HttpClient adminClient, Guid clientAccountId, Guid contractorAccountId)
    {
        var response = await adminClient.PostAsJsonAsync("/api/admin/partnerships", new { clientAccountId, contractorAccountId });
        response.EnsureSuccessStatusCode();
        var payload = await response.Content.ReadFromJsonAsync<CreatePartnershipResponse>();
        Assert.NotNull(payload);
        return payload.PartnershipId;
    }

    private sealed record PreparedContract(
        Guid ContractId,
        HttpClient ClientBClient,
        HttpClient ContractorAClient,
        HttpClient ContractorBClient);

    private sealed record CreateAccountResponse(Guid AccountId, string GeneratedPassword)
    {
        public string Login { get; init; } = string.Empty;
    }
    private sealed record CreatePartnershipResponse(Guid PartnershipId);
    private sealed record CreateContractResponse(Guid ContractId, string Status, string PendingAcceptanceByRole);
    private sealed record DashboardEventResponse(string EventType, string PayloadJson);
    private sealed record ErrorCodeResponse(string Code);
}
