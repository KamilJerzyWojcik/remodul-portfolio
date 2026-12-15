using System.Net;
using System.Net.Http.Json;

namespace Remodul.Api.IntegrationTests;

public sealed class PartnershipTests(PostgresDatabaseFixture fixture) : IClassFixture<PostgresDatabaseFixture>
{
    private readonly PostgresDatabaseFixture _fixture = fixture;

    [Fact]
    public async Task Admin_can_create_partnership_and_list_it()
    {
        var suffix = Guid.NewGuid().ToString("N")[..8];
        var clientLogin = $"klient_{suffix}";
        var contractorLogin = $"wykonawca_{suffix}";

        var adminToken = await LoginAsAdmin();
        using var adminClient = CreateAuthedClient(adminToken);

        var client = await CreateAccount(adminClient, "Client", "Klient ABC", clientLogin);
        var contractor = await CreateAccount(adminClient, "Contractor", "Wykonawca XYZ", contractorLogin);

        var createResponse = await adminClient.PostAsJsonAsync("/api/admin/partnerships", new
        {
            clientAccountId = client.AccountId,
            contractorAccountId = contractor.AccountId,
        });

        Assert.Equal(HttpStatusCode.OK, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<CreatePartnershipResponse>();
        Assert.NotNull(created);
        Assert.NotEqual(Guid.Empty, created.PartnershipId);

        var listResponse = await adminClient.GetAsync("/api/admin/partnerships");
        Assert.Equal(HttpStatusCode.OK, listResponse.StatusCode);

        var list = await listResponse.Content.ReadFromJsonAsync<List<AdminPartnershipListItemResponse>>();
        Assert.NotNull(list);

        var item = Assert.Single(list, x => x.PartnershipId == created.PartnershipId);
        Assert.Equal(client.AccountId, item.ClientAccountId);
        Assert.Equal(contractor.AccountId, item.ContractorAccountId);
        Assert.False(item.IsArchived);
        Assert.Equal("Klient ABC", item.ClientCompanyName);
        Assert.Equal("Wykonawca XYZ", item.ContractorCompanyName);
    }

    [Fact]
    public async Task Creating_duplicate_partnership_returns_409()
    {
        var suffix = Guid.NewGuid().ToString("N")[..8];
        var clientLogin = $"klient_{suffix}";
        var contractorLogin = $"wykonawca_{suffix}";

        var adminToken = await LoginAsAdmin();
        using var adminClient = CreateAuthedClient(adminToken);

        var client = await CreateAccount(adminClient, "Client", "Klient ABC", clientLogin);
        var contractor = await CreateAccount(adminClient, "Contractor", "Wykonawca XYZ", contractorLogin);

        var r1 = await adminClient.PostAsJsonAsync("/api/admin/partnerships", new
        {
            clientAccountId = client.AccountId,
            contractorAccountId = contractor.AccountId,
        });
        Assert.Equal(HttpStatusCode.OK, r1.StatusCode);

        var r2 = await adminClient.PostAsJsonAsync("/api/admin/partnerships", new
        {
            clientAccountId = client.AccountId,
            contractorAccountId = contractor.AccountId,
        });
        Assert.Equal(HttpStatusCode.Conflict, r2.StatusCode);

        var payload = await r2.Content.ReadFromJsonAsync<ErrorCodeResponse>();
        Assert.NotNull(payload);
        Assert.Equal("PARTNERSHIP_ALREADY_EXISTS", payload.Code);
    }

    [Fact]
    public async Task Creating_partnership_with_same_accounts_returns_400()
    {
        var suffix = Guid.NewGuid().ToString("N")[..8];
        var clientLogin = $"klient_{suffix}";

        var adminToken = await LoginAsAdmin();
        using var adminClient = CreateAuthedClient(adminToken);

        var client = await CreateAccount(adminClient, "Client", "Klient ABC", clientLogin);

        var response = await adminClient.PostAsJsonAsync("/api/admin/partnerships", new
        {
            clientAccountId = client.AccountId,
            contractorAccountId = client.AccountId,
        });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<ErrorCodeResponse>();
        Assert.NotNull(payload);
        Assert.Equal("INVALID_REQUEST", payload.Code);
    }

    [Fact]
    public async Task Admin_can_archive_and_restore_partnership()
    {
        var suffix = Guid.NewGuid().ToString("N")[..8];
        var clientLogin = $"klient_{suffix}";
        var contractorLogin = $"wykonawca_{suffix}";

        var adminToken = await LoginAsAdmin();
        using var adminClient = CreateAuthedClient(adminToken);

        var client = await CreateAccount(adminClient, "Client", "Klient ABC", clientLogin);
        var contractor = await CreateAccount(adminClient, "Contractor", "Wykonawca XYZ", contractorLogin);

        var created = await (await adminClient.PostAsJsonAsync("/api/admin/partnerships", new
        {
            clientAccountId = client.AccountId,
            contractorAccountId = contractor.AccountId,
        })).Content.ReadFromJsonAsync<CreatePartnershipResponse>();

        Assert.NotNull(created);

        var archive = await adminClient.PostAsync($"/api/admin/partnerships/{created.PartnershipId}/archive", content: null);
        Assert.Equal(HttpStatusCode.NoContent, archive.StatusCode);

        var listAfterArchive = await (await adminClient.GetAsync("/api/admin/partnerships"))
            .Content.ReadFromJsonAsync<List<AdminPartnershipListItemResponse>>();
        Assert.NotNull(listAfterArchive);
        Assert.True(Assert.Single(listAfterArchive, x => x.PartnershipId == created.PartnershipId).IsArchived);

        var restore = await adminClient.PostAsync($"/api/admin/partnerships/{created.PartnershipId}/restore", content: null);
        Assert.Equal(HttpStatusCode.NoContent, restore.StatusCode);

        var listAfterRestore = await (await adminClient.GetAsync("/api/admin/partnerships"))
            .Content.ReadFromJsonAsync<List<AdminPartnershipListItemResponse>>();
        Assert.NotNull(listAfterRestore);
        Assert.False(Assert.Single(listAfterRestore, x => x.PartnershipId == created.PartnershipId).IsArchived);
    }

    [Fact]
    public async Task Archive_and_restore_return_404_for_unknown_partnership()
    {
        var adminToken = await LoginAsAdmin();
        using var adminClient = CreateAuthedClient(adminToken);

        var archive = await adminClient.PostAsync($"/api/admin/partnerships/{Guid.NewGuid()}/archive", content: null);
        Assert.Equal(HttpStatusCode.NotFound, archive.StatusCode);
        var archivePayload = await archive.Content.ReadFromJsonAsync<ErrorCodeResponse>();
        Assert.NotNull(archivePayload);
        Assert.Equal("PARTNERSHIP_NOT_FOUND", archivePayload.Code);

        var restore = await adminClient.PostAsync($"/api/admin/partnerships/{Guid.NewGuid()}/restore", content: null);
        Assert.Equal(HttpStatusCode.NotFound, restore.StatusCode);
        var restorePayload = await restore.Content.ReadFromJsonAsync<ErrorCodeResponse>();
        Assert.NotNull(restorePayload);
        Assert.Equal("PARTNERSHIP_NOT_FOUND", restorePayload.Code);
    }

    [Fact]
    public async Task Contractor_can_list_their_partnerships_with_contract_slot_data()
    {
        var prepared = await PreparePartnership();
        var contractId = await CreateDraftContract(prepared.ClientClient, prepared.PartnershipId);

        var response = await prepared.ContractorClient.GetAsync("/api/contractor/partnerships");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var list = await response.Content.ReadFromJsonAsync<List<ContractorPartnershipListItemResponse>>();
        Assert.NotNull(list);

        var item = Assert.Single(list, x => x.PartnershipId == prepared.PartnershipId);
        Assert.Equal(prepared.ClientAccountId, item.ClientAccountId);
        Assert.Equal("Klient ABC", item.ClientCompanyName);
        Assert.False(item.IsArchived);
        Assert.NotNull(item.Contract);
        Assert.Equal(contractId, item.Contract!.ContractId);
        Assert.Equal("Draft", item.Contract.Status);
        Assert.Equal("None", item.Contract.PendingAcceptanceByRole);
        Assert.False(item.OrderCreationAllowed);
        Assert.Contains("contractNegotiation", item.OrderCreationBlockReasons);
    }

    [Fact]
    public async Task Partnership_without_contract_returns_null_contract_for_both_roles()
    {
        var prepared = await PreparePartnership();

        var clientResponse = await prepared.ClientClient.GetAsync("/api/client/partnerships");
        Assert.Equal(HttpStatusCode.OK, clientResponse.StatusCode);
        var clientList = await clientResponse.Content.ReadFromJsonAsync<List<ClientPartnershipListItemResponse>>();
        Assert.NotNull(clientList);
        var clientItem = Assert.Single(clientList, x => x.PartnershipId == prepared.PartnershipId);
        Assert.Null(clientItem.Contract);
        Assert.Contains("contractMissing", clientItem.OrderCreationBlockReasons);

        var contractorResponse = await prepared.ContractorClient.GetAsync("/api/contractor/partnerships");
        Assert.Equal(HttpStatusCode.OK, contractorResponse.StatusCode);
        var contractorList = await contractorResponse.Content.ReadFromJsonAsync<List<ContractorPartnershipListItemResponse>>();
        Assert.NotNull(contractorList);
        var contractorItem = Assert.Single(contractorList, x => x.PartnershipId == prepared.PartnershipId);
        Assert.Null(contractorItem.Contract);
        Assert.Contains("contractMissing", contractorItem.OrderCreationBlockReasons);
    }

    [Fact]
    public async Task Archived_partnership_contains_partnerArchived_reason_for_both_roles()
    {
        var prepared = await PreparePartnership();

        var adminToken = await LoginAsAdmin();
        using var adminClient = CreateAuthedClient(adminToken);
        var archive = await adminClient.PostAsync($"/api/admin/partnerships/{prepared.PartnershipId}/archive", content: null);
        Assert.Equal(HttpStatusCode.NoContent, archive.StatusCode);

        var clientList = await (await prepared.ClientClient.GetAsync("/api/client/partnerships"))
            .Content.ReadFromJsonAsync<List<ClientPartnershipListItemResponse>>();
        Assert.NotNull(clientList);
        Assert.Contains("partnerArchived", Assert.Single(clientList, x => x.PartnershipId == prepared.PartnershipId).OrderCreationBlockReasons);

        var contractorList = await (await prepared.ContractorClient.GetAsync("/api/contractor/partnerships"))
            .Content.ReadFromJsonAsync<List<ContractorPartnershipListItemResponse>>();
        Assert.NotNull(contractorList);
        Assert.Contains("partnerArchived", Assert.Single(contractorList, x => x.PartnershipId == prepared.PartnershipId).OrderCreationBlockReasons);
    }

    [Fact]
    public async Task Closed_contract_is_reported_with_contractClosed_reason_for_both_roles()
    {
        var prepared = await PreparePartnership();
        var contractId = await CreateDraftContract(prepared.ClientClient, prepared.PartnershipId);

        Assert.Equal(HttpStatusCode.NoContent, (await prepared.ClientClient.PostAsync($"/api/contracts/{contractId}/send", content: null)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await prepared.ContractorClient.PostAsync($"/api/contracts/{contractId}/accept", content: null)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await prepared.ClientClient.PostAsync($"/api/contracts/{contractId}/close", content: null)).StatusCode);

        var clientList = await (await prepared.ClientClient.GetAsync("/api/client/partnerships"))
            .Content.ReadFromJsonAsync<List<ClientPartnershipListItemResponse>>();
        Assert.NotNull(clientList);
        var clientItem = Assert.Single(clientList, x => x.PartnershipId == prepared.PartnershipId);
        Assert.NotNull(clientItem.Contract);
        Assert.Equal("Closed", clientItem.Contract!.Status);
        Assert.Contains("contractClosed", clientItem.OrderCreationBlockReasons);

        var contractorList = await (await prepared.ContractorClient.GetAsync("/api/contractor/partnerships"))
            .Content.ReadFromJsonAsync<List<ContractorPartnershipListItemResponse>>();
        Assert.NotNull(contractorList);
        var contractorItem = Assert.Single(contractorList, x => x.PartnershipId == prepared.PartnershipId);
        Assert.NotNull(contractorItem.Contract);
        Assert.Equal("Closed", contractorItem.Contract!.Status);
        Assert.Contains("contractClosed", contractorItem.OrderCreationBlockReasons);
    }

    [Fact]
    public async Task Client_and_contractor_partnership_endpoints_enforce_role_authorization()
    {
        var prepared = await PreparePartnership();

        var clientOnContractorEndpoint = await prepared.ClientClient.GetAsync("/api/contractor/partnerships");
        Assert.Equal(HttpStatusCode.Forbidden, clientOnContractorEndpoint.StatusCode);

        var contractorOnClientEndpoint = await prepared.ContractorClient.GetAsync("/api/client/partnerships");
        Assert.Equal(HttpStatusCode.Forbidden, contractorOnClientEndpoint.StatusCode);
    }

    [Fact]
    public async Task Orders_actors_cannot_list_owner_partnerships()
    {
        var suffix = Guid.NewGuid().ToString("N")[..8];
        var clientLogin = $"client_owner_partnership_scope_{suffix}";
        var warehousemanLogin = $"warehouseman_partnership_scope_{suffix}@example.com";
        var contractorLogin = $"contractor_owner_partnership_scope_{suffix}";
        var workerLogin = $"worker_partnership_scope_{suffix}";
        var subcontractorLogin = $"subcontractor_partnership_scope_{suffix}";
        var coordinatorLogin = $"coordinator_partnership_scope_{suffix}";

        var seedResponse = await _fixture.Client.PostAsJsonAsync("/api/test/seed", new
        {
            accounts = new object[]
            {
                new { companyName = "Client Scope", login = clientLogin, password = "HASLO1", role = "Client", status = "Active" },
                new { companyName = "Contractor Scope", login = contractorLogin, password = "HASLO2", role = "Contractor", status = "Active" },
                new { companyName = "Contractor Scope", login = workerLogin, password = "HASLO3", role = "Contractor", status = "Active" },
                new { companyName = "Contractor Scope", login = subcontractorLogin, password = "HASLO4", role = "Contractor", status = "Active" },
                new { companyName = "Contractor Scope", login = coordinatorLogin, password = "HASLO5", role = "Contractor", status = "Active" },
            },
            ordersV2Warehousemen = new object[]
            {
                new
                {
                    id = Guid.NewGuid(),
                    clientLogin,
                    firstName = "Marta",
                    lastName = "Magazyn",
                    phone = "+48 701 222 333",
                    email = warehousemanLogin,
                    password = "HASLO-WAREHOUSE",
                    isActive = true,
                },
            },
            ordersV2Profiles = new object[]
            {
                new { login = workerLogin, ordersRole = "Pracownik", tenantLogin = contractorLogin },
                new { login = subcontractorLogin, ordersRole = "Podwykonawca", tenantLogin = contractorLogin },
                new { login = coordinatorLogin, ordersRole = "Koordynator", tenantLogin = contractorLogin },
            },
        });
        Assert.Equal(HttpStatusCode.NoContent, seedResponse.StatusCode);

        using var warehousemanClient = CreateAuthedClient(await Login(warehousemanLogin, "HASLO-WAREHOUSE"));
        var clientPartnerships = await warehousemanClient.GetAsync("/api/client/partnerships");
        Assert.Equal(HttpStatusCode.Forbidden, clientPartnerships.StatusCode);

        foreach (var (login, password) in new[]
                 {
                     (workerLogin, "HASLO3"),
                     (subcontractorLogin, "HASLO4"),
                     (coordinatorLogin, "HASLO5"),
                 })
        {
            using var actorClient = CreateAuthedClient(await Login(login, password));
            var contractorPartnerships = await actorClient.GetAsync("/api/contractor/partnerships");
            Assert.Equal(HttpStatusCode.Forbidden, contractorPartnerships.StatusCode);
        }
    }

    private async Task<PreparedPartnership> PreparePartnership()
    {
        var suffix = Guid.NewGuid().ToString("N")[..8];
        var clientLogin = $"klient_{suffix}";
        var contractorLogin = $"wykonawca_{suffix}";

        var adminToken = await LoginAsAdmin();
        using var adminClient = CreateAuthedClient(adminToken);

        var client = await CreateAccount(adminClient, "Client", "Klient ABC", clientLogin);
        var contractor = await CreateAccount(adminClient, "Contractor", "Wykonawca XYZ", contractorLogin);

        var createResponse = await adminClient.PostAsJsonAsync("/api/admin/partnerships", new
        {
            clientAccountId = client.AccountId,
            contractorAccountId = contractor.AccountId,
        });
        createResponse.EnsureSuccessStatusCode();

        var created = await createResponse.Content.ReadFromJsonAsync<CreatePartnershipResponse>();
        Assert.NotNull(created);

        var clientToken = await Login(clientLogin, client.GeneratedPassword);
        var contractorToken = await Login(contractorLogin, contractor.GeneratedPassword);

        return new PreparedPartnership(
            PartnershipId: created.PartnershipId,
            ClientAccountId: client.AccountId,
            ClientClient: CreateAuthedClient(clientToken),
            ContractorAccountId: contractor.AccountId,
            ContractorClient: CreateAuthedClient(contractorToken));
    }

    private static async Task<Guid> CreateDraftContract(HttpClient clientClient, Guid partnershipId)
    {
        var createResponse = await clientClient.PostAsJsonAsync($"/api/client/partnerships/{partnershipId}/contracts/demolition", new
        {
            templateDayOfWeek = 1,
            arrivalFrom = "07:00",
            arrivalTo = "08:00",
            leadTimeDays = 7,
        });
        createResponse.EnsureSuccessStatusCode();

        var created = await createResponse.Content.ReadFromJsonAsync<CreateContractResponse>();
        Assert.NotNull(created);
        return created.ContractId;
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

    private sealed record PreparedPartnership(
        Guid PartnershipId,
        Guid ClientAccountId,
        HttpClient ClientClient,
        Guid ContractorAccountId,
        HttpClient ContractorClient);

    private sealed record CreateAccountResponse(Guid AccountId, string GeneratedPassword);
    private sealed record CreatePartnershipResponse(Guid PartnershipId);
    private sealed record CreateContractResponse(Guid ContractId);
    private sealed record ErrorCodeResponse(string Code);

    private sealed record AdminPartnershipListItemResponse(
        Guid PartnershipId,
        Guid ClientAccountId,
        Guid ContractorAccountId,
        bool IsArchived,
        string ClientCompanyName,
        string ContractorCompanyName);

    private sealed record ContractSlotResponse(Guid ContractId, string Status, string PendingAcceptanceByRole);

    private sealed record ClientPartnershipListItemResponse(
        Guid PartnershipId,
        Guid ContractorAccountId,
        string ContractorCompanyName,
        bool IsArchived,
        ContractSlotResponse? Contract,
        bool OrderCreationAllowed,
        List<string> OrderCreationBlockReasons);

    private sealed record ContractorPartnershipListItemResponse(
        Guid PartnershipId,
        Guid ClientAccountId,
        string ClientCompanyName,
        bool IsArchived,
        ContractSlotResponse? Contract,
        bool OrderCreationAllowed,
        List<string> OrderCreationBlockReasons);
}
