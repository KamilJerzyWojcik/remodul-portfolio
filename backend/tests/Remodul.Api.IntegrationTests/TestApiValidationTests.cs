using System.Net;
using System.Net.Http.Json;

namespace Remodul.Api.IntegrationTests;

public sealed class TestApiValidationTests(PostgresDatabaseFixture fixture) : IClassFixture<PostgresDatabaseFixture>
{
    private readonly PostgresDatabaseFixture _fixture = fixture;

    [Fact]
    public async Task Clock_endpoint_returns_invalid_date_with_field_error_for_bad_payload()
    {
        var response = await _fixture.Client.PostAsJsonAsync("/api/test/clock", new { today = "bad-date" });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);

        var payload = await response.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("INVALID_DATE", payload.Code);
        Assert.Contains(payload.FieldErrors, x => x.Field == "today");
    }

    [Fact]
    public async Task Seed_endpoint_returns_invalid_role_for_unknown_account_role()
    {
        var response = await _fixture.Client.PostAsJsonAsync("/api/test/seed", new
        {
            accounts = new[]
            {
                new { companyName = "X", login = $"seed_invalid_role_{Guid.NewGuid():N}", password = "P", role = "UnknownRole", status = "Active" },
            },
        });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("INVALID_ROLE", payload.Code);
    }

    [Fact]
    public async Task Seed_endpoint_returns_invalid_status_for_unknown_account_status()
    {
        var response = await _fixture.Client.PostAsJsonAsync("/api/test/seed", new
        {
            accounts = new[]
            {
                new { companyName = "X", login = $"seed_invalid_status_{Guid.NewGuid():N}", password = "P", role = "Client", status = "UnknownStatus" },
            },
        });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("INVALID_STATUS", payload.Code);
    }

    [Fact]
    public async Task Seed_endpoint_returns_field_errors_for_oversized_runtime_strings()
    {
        var response = await _fixture.Client.PostAsJsonAsync("/api/test/seed", new
        {
            accounts = new[]
            {
                new
                {
                    companyName = new string('c', 201),
                    login = new string('l', 101),
                    password = new string('p', 201),
                    role = "Client",
                    status = "Active",
                },
            },
        });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("VALIDATION_REQUIRED_FIELD", payload.Code);
        Assert.Contains(payload.FieldErrors, x => x.Field == "accounts[0].companyName");
        Assert.Contains(payload.FieldErrors, x => x.Field == "accounts[0].login");
        Assert.Contains(payload.FieldErrors, x => x.Field == "accounts[0].password");
    }

    [Fact]
    public async Task Seed_endpoint_returns_field_errors_for_invalid_runtime_formats()
    {
        var response = await _fixture.Client.PostAsJsonAsync("/api/test/seed", new
        {
            accounts = new[]
            {
                new { companyName = "Klient", login = "bad login", password = "HASLO123", role = "Client", status = "Active" },
            },
            ordersV2Partners = new[]
            {
                new
                {
                    clientLogin = "bad login",
                    firstName = "Jan",
                    lastName = "Partner",
                    phone = "abc",
                    email = "bad-email",
                    password = "HASLO123",
                    isActive = true,
                },
            },
            ordersV2Profiles = new[]
            {
                new
                {
                    login = "bad login",
                    ordersRole = "Koordynator",
                    tenantLogin = "bad login",
                    firstName = new string('x', 121),
                    email = "bad-email",
                    isActive = true,
                },
            },
            ordersV2Warehousemen = new[]
            {
                new
                {
                    clientLogin = "bad login",
                    firstName = "Jan",
                    lastName = "Magazyn",
                    phone = "abc",
                    email = "bad-email",
                    password = "HASLO123",
                    isActive = true,
                },
            },
            ordersV2Subcontractors = new[]
            {
                new
                {
                    contractorLogin = "bad login",
                    firstName = "Jan",
                    lastName = "Sub",
                    phone = "abc",
                    email = "bad-email",
                    password = "HASLO123",
                    isActive = true,
                },
            },
            ordersV2Workers = new[]
            {
                new
                {
                    contractorLogin = "bad login",
                    firstName = "Jan",
                    lastName = "Worker",
                    phone = "abc",
                    email = "bad-email",
                    isActive = true,
                },
            },
            foremen = new[]
            {
                new
                {
                    contractorLogin = "bad login",
                    firstName = "Jan",
                    lastName = "Foreman",
                    phone = "abc",
                    reference = new string('r', 101),
                },
            },
        });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("VALIDATION_REQUIRED_FIELD", payload.Code);
        Assert.Contains(payload.FieldErrors, x => x.Field == "accounts[0].login");
        Assert.Contains(payload.FieldErrors, x => x.Field == "ordersV2Profiles[0].login");
        Assert.Contains(payload.FieldErrors, x => x.Field == "ordersV2Profiles[0].tenantLogin");
        Assert.Contains(payload.FieldErrors, x => x.Field == "ordersV2Profiles[0].firstName");
        Assert.Contains(payload.FieldErrors, x => x.Field == "ordersV2Profiles[0].email");
        Assert.Contains(payload.FieldErrors, x => x.Field == "ordersV2Partners[0].phone");
        Assert.Contains(payload.FieldErrors, x => x.Field == "ordersV2Partners[0].email");
        Assert.Contains(payload.FieldErrors, x => x.Field == "ordersV2Warehousemen[0].phone");
        Assert.Contains(payload.FieldErrors, x => x.Field == "ordersV2Warehousemen[0].email");
        Assert.Contains(payload.FieldErrors, x => x.Field == "ordersV2Subcontractors[0].phone");
        Assert.Contains(payload.FieldErrors, x => x.Field == "ordersV2Subcontractors[0].email");
        Assert.Contains(payload.FieldErrors, x => x.Field == "ordersV2Workers[0].phone");
        Assert.Contains(payload.FieldErrors, x => x.Field == "ordersV2Workers[0].email");
        Assert.Contains(payload.FieldErrors, x => x.Field == "foremen[0].phone");
        Assert.Contains(payload.FieldErrors, x => x.Field == "foremen[0].reference");
    }

    [Fact]
    public async Task Seed_endpoint_can_create_active_contract_for_seeded_partnership()
    {
        var suffix = Guid.NewGuid().ToString("N")[..8];
        var clientLogin = $"seed_client_{suffix}";
        var specialistLogin = $"seed_specialist_{suffix}";
        var contractorLogin = $"seed_contractor_{suffix}";
        var partnershipId = Guid.NewGuid();

        var seedResponse = await _fixture.Client.PostAsJsonAsync("/api/test/seed", new
        {
            accounts = new object[]
            {
                new { companyName = "Klient Seed", login = clientLogin, password = "HASLO1", role = "Client", status = "Active" },
                new { companyName = "Klient Seed", login = specialistLogin, password = "HASLO2", role = "Client", status = "Active" },
                new { companyName = "Wykonawca Seed", login = contractorLogin, password = "HASLO3", role = "Contractor", status = "Active" },
            },
            partnerships = new object[]
            {
                new { id = partnershipId, clientLogin, contractorLogin, isArchived = false },
            },
            contracts = new object[]
            {
                new
                {
                    id = Guid.NewGuid(),
                    partnershipId,
                    templateDayOfWeek = 1,
                    arrivalFrom = "07:00",
                    arrivalTo = "08:00",
                    leadTimeDays = 7,
                },
            },
            ordersV2Profiles = new object[]
            {
                new { login = specialistLogin, ordersRole = "Specjalista", tenantLogin = clientLogin, isActive = true },
            },
        });

        Assert.Equal(HttpStatusCode.NoContent, seedResponse.StatusCode);

        var clientToken = await Login(clientLogin, "HASLO1");
        using var clientClient = CreateAuthedClient(clientToken);

        var clientPartnerships = await clientClient.GetFromJsonAsync<List<ClientPartnershipListItemResponse>>("/api/client/partnerships");
        Assert.NotNull(clientPartnerships);

        var clientPartnership = Assert.Single(clientPartnerships, x => x.PartnershipId == partnershipId);
        Assert.NotNull(clientPartnership.Contract);
        Assert.Equal("Active", clientPartnership.Contract!.Status);
        Assert.True(clientPartnership.OrderCreationAllowed);
        Assert.Empty(clientPartnership.OrderCreationBlockReasons);

        var specialistToken = await Login(specialistLogin, "HASLO2");
        using var specialistClient = CreateAuthedClient(specialistToken);

        var companies = await specialistClient.GetFromJsonAsync<List<ExecutorCompanyListItemResponse>>("/api/orders-v2/executor-companies");
        Assert.NotNull(companies);

        var company = Assert.Single(companies);
        Assert.Equal("Wykonawca Seed", company.CompanyName);
    }

    [Fact]
    public async Task Seed_endpoint_can_create_orders_v2_worker_for_seeded_coordinator()
    {
        var suffix = Guid.NewGuid().ToString("N")[..8];
        var contractorLogin = $"seed_contractor_{suffix}";
        var coordinatorLogin = $"seed_coordinator_{suffix}";

        var seedResponse = await _fixture.Client.PostAsJsonAsync("/api/test/seed", new
        {
            accounts = new object[]
            {
                new { companyName = "Wykonawca Seed", login = contractorLogin, password = "HASLO3", role = "Contractor", status = "Active" },
                new { companyName = "Wykonawca Seed", login = coordinatorLogin, password = "HASLO4", role = "Contractor", status = "Active" },
            },
            ordersV2Profiles = new object[]
            {
                new { login = coordinatorLogin, ordersRole = "Koordynator", tenantLogin = contractorLogin, isActive = true },
            },
            ordersV2Workers = new object[]
            {
                new
                {
                    id = Guid.NewGuid(),
                    contractorLogin,
                    firstName = "Jan",
                    lastName = "Brygadzista",
                    phone = "+48 700 123 456",
                    email = $"worker_{suffix}@example.com",
                    isActive = true,
                },
            },
        });

        Assert.Equal(HttpStatusCode.NoContent, seedResponse.StatusCode);

        var coordinatorToken = await Login(coordinatorLogin, "HASLO4");
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var workers = await coordinatorClient.GetFromJsonAsync<List<OrderV2WorkerResponse>>("/api/orders-v2/workers");
        Assert.NotNull(workers);

        var worker = Assert.Single(workers);
        Assert.Equal("Jan", worker.FirstName);
        Assert.Equal("Brygadzista", worker.LastName);
        Assert.True(worker.IsActive);
    }

    [Fact]
    public async Task Seed_endpoint_can_create_orders_v2_warehouseman_for_seeded_specialist()
    {
        var suffix = Guid.NewGuid().ToString("N")[..8];
        var clientLogin = $"seed_client_{suffix}";
        var specialistLogin = $"seed_specialist_{suffix}";
        var warehousemanEmail = $"warehouseman_{suffix}@example.com";

        var seedResponse = await _fixture.Client.PostAsJsonAsync("/api/test/seed", new
        {
            accounts = new object[]
            {
                new { companyName = "Klient Seed", login = clientLogin, password = "HASLO1", role = "Client", status = "Active" },
                new { companyName = "Klient Seed", login = specialistLogin, password = "HASLO2", role = "Client", status = "Active" },
            },
            ordersV2Profiles = new object[]
            {
                new { login = specialistLogin, ordersRole = "Specjalista", tenantLogin = clientLogin, isActive = true },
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
                    email = warehousemanEmail,
                    password = "HASLO7",
                    isActive = true,
                },
            },
        });

        Assert.Equal(HttpStatusCode.NoContent, seedResponse.StatusCode);

        var specialistToken = await Login(specialistLogin, "HASLO2");
        using var specialistClient = CreateAuthedClient(specialistToken);

        var warehousemen = await specialistClient.GetFromJsonAsync<List<OrderV2WarehousemanResponse>>("/api/orders-v2/warehousemen");
        Assert.NotNull(warehousemen);

        var warehouseman = Assert.Single(warehousemen);
        Assert.Equal("Marta", warehouseman.FirstName);
        Assert.Equal("Magazyn", warehouseman.LastName);
        Assert.Equal(warehousemanEmail, warehouseman.Email);
        Assert.True(warehouseman.IsActive);
    }

    private async Task<HttpClient> Login(string login, string password)
    {
        var session = await _fixture.Factory.LoginAsCookieSession(login, password);
        return session.Client;
    }

    private static HttpClient CreateAuthedClient(HttpClient client) => client;

    private sealed record ApiErrorResponse(string Code, string Message, List<ApiFieldError> FieldErrors);
    private sealed record ApiFieldError(string Field, string Message);
    private sealed record ContractSlotResponse(Guid ContractId, string Status, string PendingAcceptanceByRole);
    private sealed record ClientPartnershipListItemResponse(
        Guid PartnershipId,
        Guid ContractorAccountId,
        string ContractorCompanyName,
        bool IsArchived,
        ContractSlotResponse? Contract,
        bool OrderCreationAllowed,
        List<string> OrderCreationBlockReasons);
    private sealed record ExecutorCompanyListItemResponse(Guid AccountId, string CompanyName);
    private sealed record OrderV2WorkerResponse(
        Guid WorkerId,
        string FirstName,
        string LastName,
        string Phone,
        string Email,
        bool IsActive);
    private sealed record OrderV2WarehousemanResponse(
        Guid WarehousemanId,
        string FirstName,
        string LastName,
        string Phone,
        string Email,
        bool IsActive);
}
