using System.Net;
using System.Net.Http.Json;

namespace Remodul.Api.IntegrationTests;

public sealed class TestApiSeedEndToEndTests(PostgresDatabaseFixture fixture) : IClassFixture<PostgresDatabaseFixture>
{
    private readonly PostgresDatabaseFixture _fixture = fixture;

    [Fact]
    public async Task Seed_endpoint_creates_full_cross_module_test_scenario_visible_through_owner_apis()
    {
        var suffix = Guid.NewGuid().ToString("N")[..8];
        var clientLogin = $"seed_full_client_{suffix}";
        var specialistLogin = $"seed_full_specialist_{suffix}";
        var contractorLogin = $"seed_full_contractor_{suffix}";
        var coordinatorLogin = $"seed_full_coordinator_{suffix}";
        var partnerEmail = $"seed_full_partner_{suffix}@example.com";
        var warehousemanEmail = $"seed_full_warehouseman_{suffix}@example.com";
        var subcontractorEmail = $"seed_full_subcontractor_{suffix}@example.com";
        var workerEmail = $"seed_full_worker_{suffix}@example.com";
        var partnershipId = Guid.NewGuid();
        var contractId = Guid.NewGuid();
        var subcontractorId = Guid.NewGuid();
        var workerId = Guid.NewGuid();

        var seedResponse = await _fixture.Client.PostAsJsonAsync("/api/test/seed", new
        {
            accounts = new object[]
            {
                new { companyName = "Seed Full Client", login = clientLogin, password = "HASLO1", role = "Client", status = "Active" },
                new { companyName = "Seed Full Client", login = specialistLogin, password = "HASLO2", role = "Client", status = "Active" },
                new { companyName = "Seed Full Contractor", login = contractorLogin, password = "HASLO3", role = "Contractor", status = "Active" },
                new { companyName = "Seed Full Contractor", login = coordinatorLogin, password = "HASLO4", role = "Contractor", status = "Active" },
            },
            partnerships = new object[]
            {
                new { id = partnershipId, clientLogin, contractorLogin, isArchived = false },
            },
            contracts = new object[]
            {
                new
                {
                    id = contractId,
                    partnershipId,
                    templateDayOfWeek = 1,
                    arrivalFrom = "07:00",
                    arrivalTo = "09:00",
                    leadTimeDays = 7,
                    cancellationFreeDays = 3,
                    deviationsRequireJustification = true,
                },
            },
            ordersV2Profiles = new object[]
            {
                new { login = specialistLogin, ordersRole = "Specjalista", tenantLogin = clientLogin, isActive = true },
                new { login = coordinatorLogin, ordersRole = "Koordynator", tenantLogin = contractorLogin, isActive = true },
            },
            ordersV2Partners = new object[]
            {
                new
                {
                    id = Guid.NewGuid(),
                    clientLogin,
                    firstName = "Anna",
                    lastName = "Partner",
                    phone = "+48 700 300 201",
                    email = partnerEmail,
                    password = "HASLO-PARTNER",
                    isActive = true,
                },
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
                    password = "HASLO-WAREHOUSE",
                    isActive = true,
                },
            },
            ordersV2Subcontractors = new object[]
            {
                new
                {
                    id = subcontractorId,
                    contractorLogin,
                    firstName = "Piotr",
                    lastName = "Podwykonawca",
                    phone = "+48 600 300 200",
                    email = subcontractorEmail,
                    password = "HASLO-SUB",
                    isActive = true,
                },
            },
            ordersV2Workers = new object[]
            {
                new
                {
                    id = workerId,
                    contractorLogin,
                    firstName = "Jan",
                    lastName = "Brygadzista",
                    phone = "+48 700 123 456",
                    email = workerEmail,
                    isActive = true,
                },
            },
            foremen = new object[]
            {
                new { contractorLogin, firstName = "Adam", lastName = "Foreman", phone = "+48 600 100 200", reference = "adam" },
            },
            foremanBookings = new object[]
            {
                new { foremanReference = "adam", date = "2026-02-23" },
            },
        });
        Assert.Equal(HttpStatusCode.NoContent, seedResponse.StatusCode);

        using var clientSession = await Login(clientLogin, "HASLO1");
        using var contractorSession = await Login(contractorLogin, "HASLO3");
        using var specialistSession = await Login(specialistLogin, "HASLO2");
        using var coordinatorSession = await Login(coordinatorLogin, "HASLO4");
        using var partnerSession = await Login(partnerEmail, "HASLO-PARTNER");
        using var warehousemanSession = await Login(warehousemanEmail, "HASLO-WAREHOUSE");

        Assert.Equal("Client", clientSession.Role);
        Assert.Equal("Contractor", contractorSession.Role);
        Assert.Equal("Specjalista", specialistSession.OrdersRole);
        Assert.Equal("Koordynator", coordinatorSession.OrdersRole);
        Assert.Equal("OrdersActor", partnerSession.AccountKind);
        Assert.Equal("Partner", partnerSession.OrdersRole);
        Assert.Equal("OrdersActor", warehousemanSession.AccountKind);
        Assert.Equal("Magazynier", warehousemanSession.OrdersRole);

        var partnerships = await clientSession.Client.GetFromJsonAsync<List<ClientPartnershipListItemResponse>>("/api/client/partnerships");
        Assert.NotNull(partnerships);
        var partnership = Assert.Single(partnerships, x => x.PartnershipId == partnershipId);
        Assert.Equal("Seed Full Contractor", partnership.ContractorCompanyName);
        Assert.NotNull(partnership.Contract);
        Assert.Equal(contractId, partnership.Contract.ContractId);
        Assert.Equal("Active", partnership.Contract.Status);

        var foremen = await coordinatorSession.Client.GetFromJsonAsync<List<ForemanListItemResponse>>("/api/contractor/foremen");
        Assert.NotNull(foremen);
        Assert.Contains(foremen, x => x.FullName == "Adam Foreman");

        var availability = await coordinatorSession.Client.GetFromJsonAsync<List<ForemanAvailabilityResponse>>(
            "/api/contractor/foremen/availability?date=2026-02-23");
        Assert.NotNull(availability);
        var bookedForeman = Assert.Single(availability, x => x.FullName == "Adam Foreman");
        Assert.False(bookedForeman.Selectable);

        var executorCompanies = await specialistSession.Client.GetFromJsonAsync<List<ExecutorCompanyListItemResponse>>(
            "/api/orders-v2/executor-companies");
        Assert.NotNull(executorCompanies);
        Assert.Contains(executorCompanies, x => x.CompanyName == "Seed Full Contractor");

        var partners = await specialistSession.Client.GetFromJsonAsync<List<OrderV2PartnerResponse>>(
            "/api/orders-v2/partners");
        Assert.NotNull(partners);
        Assert.Contains(partners, x => x.Email == partnerEmail && x.FirstName == "Anna" && x.IsActive);

        var warehousemen = await specialistSession.Client.GetFromJsonAsync<List<OrderV2WarehousemanResponse>>(
            "/api/orders-v2/warehousemen");
        Assert.NotNull(warehousemen);
        Assert.Contains(warehousemen, x => x.Email == warehousemanEmail && x.FirstName == "Marta" && x.IsActive);

        var subcontractors = await coordinatorSession.Client.GetFromJsonAsync<List<OrderV2SubcontractorResponse>>(
            "/api/orders-v2/subcontractors");
        Assert.NotNull(subcontractors);
        Assert.Contains(subcontractors, x => x.SubcontractorId == subcontractorId && x.Email == subcontractorEmail);

        var workers = await coordinatorSession.Client.GetFromJsonAsync<List<OrderV2WorkerResponse>>(
            "/api/orders-v2/workers");
        Assert.NotNull(workers);
        Assert.Contains(workers, x => x.WorkerId == workerId && x.Email == workerEmail);
    }

    private async Task<AuthenticatedTestSession> Login(string login, string password)
        => await _fixture.Factory.LoginAsCookieSession(login, password);

    private sealed record ContractSlotResponse(Guid ContractId, string Status, string PendingAcceptanceByRole);
    private sealed record ClientPartnershipListItemResponse(
        Guid PartnershipId,
        Guid ContractorAccountId,
        string ContractorCompanyName,
        bool IsArchived,
        ContractSlotResponse? Contract,
        bool OrderCreationAllowed,
        List<string> OrderCreationBlockReasons);

    private sealed record ForemanListItemResponse(Guid ForemanId, string FirstName, string LastName, string Phone, string FullName);
    private sealed record ForemanAvailabilityResponse(Guid ForemanId, string FullName, bool Selectable);
    private sealed record ExecutorCompanyListItemResponse(Guid AccountId, string CompanyName);
    private sealed record OrderV2PartnerResponse(
        Guid PartnerId,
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

    private sealed record OrderV2SubcontractorResponse(
        Guid SubcontractorId,
        string FirstName,
        string LastName,
        string Phone,
        string Email,
        bool IsActive);

    private sealed record OrderV2WorkerResponse(
        Guid WorkerId,
        string FirstName,
        string LastName,
        string Phone,
        string Email,
        bool IsActive);
}
