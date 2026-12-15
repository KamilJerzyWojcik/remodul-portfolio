using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Remodul.Api.Infrastructure.Persistence;
using Remodul.Collaboration.Application.TestSupport;
using Remodul.Directories.Application.TestSupport;
using Remodul.Iam.Application.Ports;
using Remodul.Iam.Application.TestSupport;
using Remodul.Orders.Application.TestSupport;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Api.IntegrationTests;

public sealed class TestSupportSeedPortTests(PostgresDatabaseFixture fixture) : IClassFixture<PostgresDatabaseFixture>
{
    private readonly PostgresDatabaseFixture _fixture = fixture;

    [Fact]
    public async Task Iam_test_seed_port_validates_accounts_and_marks_orders_actor_accounts()
    {
        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var iam = scope.ServiceProvider.GetRequiredService<IIamTestSeedPort>();
        var accountReader = scope.ServiceProvider.GetRequiredService<IIamAccountContextReadPort>();

        var invalidRole = await iam.Seed(new IamTestSeedRequest(
            [new IamTestAccountSeed("Invalid", $"iam_invalid_role_{Guid.NewGuid():N}", "HASLO", "UnknownRole", "Active")],
            [],
            []), CancellationToken.None);
        Assert.NotNull(invalidRole.Failure);
        Assert.Equal("INVALID_ROLE", invalidRole.Failure.Code);

        var invalidStatus = await iam.Seed(new IamTestSeedRequest(
            [new IamTestAccountSeed("Invalid", $"iam_invalid_status_{Guid.NewGuid():N}", "HASLO", "Client", "UnknownStatus")],
            [],
            []), CancellationToken.None);
        Assert.NotNull(invalidStatus.Failure);
        Assert.Equal("INVALID_STATUS", invalidStatus.Failure.Code);

        var suffix = Guid.NewGuid().ToString("N")[..8];
        var specialistLogin = $"iam_specialist_{suffix}";
        var partnerEmail = $"iam_partner_{suffix}@example.com";

        var seeded = await iam.Seed(new IamTestSeedRequest(
            [new IamTestAccountSeed("Seed Client", specialistLogin, "HASLO1", "Client", "Active")],
            [specialistLogin],
            [
                new IamTestOrdersActorAccountSeed(
                    Id: null,
                    FirstName: "Anna",
                    LastName: "Partner",
                    Email: partnerEmail,
                    Password: "HASLO-PARTNER",
                    IsActive: true,
                    Kind: IamTestOrdersActorAccountKind.Partner),
            ]), CancellationToken.None);

        Assert.Null(seeded.Failure);
        Assert.Contains(specialistLogin, seeded.AccountsByLogin.Keys);
        Assert.Contains(partnerEmail, seeded.AccountsByLogin.Keys);

        var actorAccount = await accountReader.GetById(seeded.AccountsByLogin[partnerEmail].AccountId, CancellationToken.None);
        Assert.NotNull(actorAccount);
        Assert.Equal(IamAccountKind.OrdersActor, actorAccount.AccountKind);
        Assert.Equal("Client", actorAccount.Role);
    }

    [Fact]
    public async Task Collaboration_and_directories_test_seed_ports_validate_roles_and_seed_visible_owner_data()
    {
        var suffix = Guid.NewGuid().ToString("N")[..8];
        var clientLogin = $"ports_client_{suffix}";
        var contractorLogin = $"ports_contractor_{suffix}";
        var coordinatorLogin = $"ports_coordinator_{suffix}";
        var partnershipId = Guid.NewGuid();
        var contractId = Guid.NewGuid();

        await using (var scope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var iam = scope.ServiceProvider.GetRequiredService<IIamTestSeedPort>();
            var collaboration = scope.ServiceProvider.GetRequiredService<ICollaborationTestSeedPort>();
            var directories = scope.ServiceProvider.GetRequiredService<IDirectoriesTestSeedPort>();
            var orders = scope.ServiceProvider.GetRequiredService<IOrdersTestSeedPort>();

            var iamResult = await iam.Seed(new IamTestSeedRequest(
                [
                    new IamTestAccountSeed("Ports Client", clientLogin, "HASLO1", "Client", "Active"),
                    new IamTestAccountSeed("Ports Contractor", contractorLogin, "HASLO2", "Contractor", "Active"),
                    new IamTestAccountSeed("Ports Contractor", coordinatorLogin, "HASLO3", "Contractor", "Active"),
                ],
                [],
                []), CancellationToken.None);
            Assert.Null(iamResult.Failure);

            var client = iamResult.AccountsByLogin[clientLogin];
            var contractor = iamResult.AccountsByLogin[contractorLogin];
            var coordinator = iamResult.AccountsByLogin[coordinatorLogin];

            var ordersFailure = await orders.Seed(new OrdersTestSeedRequest(
                [new OrdersTestActorProfileSeed(coordinator.AccountId, "Koordynator", contractor.AccountId, true)],
                [],
                [],
                [],
                []), CancellationToken.None);
            Assert.Null(ordersFailure);

            var invalidPartnership = await collaboration.Seed(new CollaborationTestSeedRequest(
                [
                    new CollaborationTestPartnershipSeed(
                        Id: null,
                        ClientAccountId: client.AccountId,
                        ClientRole: "Contractor",
                        ContractorAccountId: contractor.AccountId,
                        ContractorRole: contractor.Role,
                        IsArchived: false),
                ],
                []), CancellationToken.None);
            Assert.NotNull(invalidPartnership);
            Assert.Equal("INVALID_PARTNERSHIP_CLIENT_ROLE", invalidPartnership.Code);

            var collaborationFailure = await collaboration.Seed(new CollaborationTestSeedRequest(
                [
                    new CollaborationTestPartnershipSeed(
                        partnershipId.ToString(),
                        client.AccountId,
                        client.Role,
                        contractor.AccountId,
                        contractor.Role,
                        IsArchived: false),
                ],
                [
                    new CollaborationTestContractSeed(
                        contractId.ToString(),
                        partnershipId.ToString(),
                        TemplateDayOfWeek: 1,
                        ArrivalFrom: "07:00",
                        ArrivalTo: "09:00",
                        LeadTimeDays: 7,
                        CancellationFreeDays: 3,
                        DeviationsRequireJustification: true),
                ]), CancellationToken.None);
            Assert.Null(collaborationFailure);

            var directoriesResult = await directories.Seed(new DirectoriesTestSeedRequest(
                [
                    new DirectoriesTestForemanSeed(
                        contractor.AccountId,
                        contractor.Role,
                        "Adam",
                        "Ports",
                        "+48 600 100 200",
                        "adam"),
                ],
                [new DirectoriesTestForemanBookingSeed("adam", "2026-02-23")]), CancellationToken.None);
            Assert.Null(directoriesResult.Failure);
            Assert.Contains("adam", directoriesResult.ForemanIdsByReference.Keys);
        }

        using var clientSession = await _fixture.Factory.LoginAsCookieSession(clientLogin, "HASLO1");
        using var coordinatorSession = await _fixture.Factory.LoginAsCookieSession(coordinatorLogin, "HASLO3");

        var partnerships = await clientSession.Client.GetFromJsonAsync<List<ClientPartnershipListItemResponse>>("/api/client/partnerships");
        Assert.NotNull(partnerships);
        var partnership = Assert.Single(partnerships, x => x.PartnershipId == partnershipId);
        Assert.Equal(contractId, partnership.Contract?.ContractId);

        var availability = await coordinatorSession.Client.GetFromJsonAsync<List<ForemanAvailabilityResponse>>(
            "/api/contractor/foremen/availability?date=2026-02-23");
        Assert.NotNull(availability);
        var bookedForeman = Assert.Single(availability, x => x.FullName == "Adam Ports");
        Assert.False(bookedForeman.Selectable);
    }

    [Fact]
    public async Task Orders_test_seed_port_validates_roles_replaces_contacts_and_reports_invalid_foreman_scenario()
    {
        var suffix = Guid.NewGuid().ToString("N")[..8];
        var clientLogin = $"orders_ports_client_{suffix}";
        var specialistLogin = $"orders_ports_specialist_{suffix}";
        var contractorLogin = $"orders_ports_contractor_{suffix}";
        var coordinatorLogin = $"orders_ports_coordinator_{suffix}";
        var partnerEmail = $"orders_ports_partner_{suffix}@example.com";
        var warehousemanEmail = $"orders_ports_warehouseman_{suffix}@example.com";
        var subcontractorId = Guid.NewGuid();
        var workerId = Guid.NewGuid();

        await using (var scope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var iam = scope.ServiceProvider.GetRequiredService<IIamTestSeedPort>();
            var orders = scope.ServiceProvider.GetRequiredService<IOrdersTestSeedPort>();

            var iamResult = await iam.Seed(new IamTestSeedRequest(
                [
                    new IamTestAccountSeed("Orders Ports Client", clientLogin, "HASLO1", "Client", "Active"),
                    new IamTestAccountSeed("Orders Ports Client", specialistLogin, "HASLO2", "Client", "Active"),
                    new IamTestAccountSeed("Orders Ports Contractor", contractorLogin, "HASLO3", "Contractor", "Active"),
                    new IamTestAccountSeed("Orders Ports Contractor", coordinatorLogin, "HASLO4", "Contractor", "Active"),
                ],
                [],
                [
                    new IamTestOrdersActorAccountSeed(null, "Anna", "Partner", partnerEmail, "HASLO-PARTNER", true, IamTestOrdersActorAccountKind.Partner),
                    new IamTestOrdersActorAccountSeed(null, "Marta", "Magazyn", warehousemanEmail, "HASLO-WAREHOUSE", true, IamTestOrdersActorAccountKind.Warehouseman),
                ]), CancellationToken.None);
            Assert.Null(iamResult.Failure);

            var client = iamResult.AccountsByLogin[clientLogin];
            var specialist = iamResult.AccountsByLogin[specialistLogin];
            var contractor = iamResult.AccountsByLogin[contractorLogin];
            var coordinator = iamResult.AccountsByLogin[coordinatorLogin];
            var partner = iamResult.AccountsByLogin[partnerEmail];
            var warehouseman = iamResult.AccountsByLogin[warehousemanEmail];

            var invalidRole = await orders.Seed(new OrdersTestSeedRequest(
                [new OrdersTestActorProfileSeed(specialist.AccountId, "UnknownOrdersRole", client.AccountId, true)],
                [],
                [],
                [],
                []), CancellationToken.None);
            Assert.NotNull(invalidRole);
            Assert.Equal("INVALID_ORDERS_V2_ROLE", invalidRole.Code);

            var ordersFailure = await orders.Seed(new OrdersTestSeedRequest(
                [
                    new OrdersTestActorProfileSeed(specialist.AccountId, "Specjalista", client.AccountId, true),
                    new OrdersTestActorProfileSeed(
                        coordinator.AccountId,
                        "Koordynator",
                        contractor.AccountId,
                        true,
                        "Kamil",
                        "Koordynator",
                        coordinatorLogin),
                ],
                [
                    new OrdersTestPartnerContactSeed(
                        partner.AccountId,
                        client.AccountId,
                        client.Role,
                        "Anna",
                        "Partner",
                        "+48 700 300 201",
                        partnerEmail,
                        true),
                ],
                [
                    new OrdersTestWarehousemanContactSeed(
                        warehouseman.AccountId,
                        client.AccountId,
                        client.Role,
                        "Marta",
                        "Magazyn",
                        "+48 701 222 333",
                        warehousemanEmail,
                        true),
                ],
                [
                    new OrdersTestSubcontractorSeed(
                        subcontractorId.ToString(),
                        contractor.AccountId,
                        contractor.Role,
                        "Piotr",
                        "Podwykonawca",
                        "+48 600 300 200",
                        $"orders_ports_sub_{suffix}@example.com",
                        "HASLO-SUB",
                        true),
                ],
                [
                    new OrdersTestWorkerSeed(
                        workerId.ToString(),
                        contractor.AccountId,
                        contractor.Role,
                        "Jan",
                        "Brygadzista",
                        "+48 700 123 456",
                        $"orders_ports_worker_{suffix}@example.com",
                        true),
                ]), CancellationToken.None);
            Assert.Null(ordersFailure);

            var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
            var coordinatorProfile = await db.Set<OrderV2ActorProfileEntity>()
                .AsNoTracking()
                .SingleAsync(x => x.AccountId == coordinator.AccountId, CancellationToken.None);
            Assert.Equal("Kamil", coordinatorProfile.FirstName);
            Assert.Equal("Koordynator", coordinatorProfile.LastName);
            Assert.Equal(coordinatorLogin, coordinatorProfile.Email);

            var replacePartner = await orders.Seed(new OrdersTestSeedRequest(
                [],
                [
                    new OrdersTestPartnerContactSeed(
                        partner.AccountId,
                        client.AccountId,
                        client.Role,
                        "Anna",
                        "Partner-Updated",
                        "+48 700 300 202",
                        partnerEmail,
                        true),
                ],
                [],
                [],
                []), CancellationToken.None);
            Assert.Null(replacePartner);

            var profileKind = await iam.Seed(new IamTestSeedRequest(
                [],
                [specialistLogin, coordinatorLogin],
                []), CancellationToken.None);
            Assert.Null(profileKind.Failure);

            var invalidScenario = await orders.SeedForemanWorkDocumentation(
                Guid.NewGuid(),
                (OrdersForemanWorkDocumentationTestScenario)999,
                CancellationToken.None);
            Assert.NotNull(invalidScenario);
            Assert.Equal("INVALID_FOREMAN_WORK_DOCUMENTATION_SCENARIO", invalidScenario.Code);

            var missingOrder = await orders.SeedForemanWorkDocumentation(
                Guid.NewGuid(),
                OrdersForemanWorkDocumentationTestScenario.Completed,
                CancellationToken.None);
            Assert.NotNull(missingOrder);
            Assert.Equal("ORDER_NOT_FOUND", missingOrder.Code);
        }

        using var specialistSession = await _fixture.Factory.LoginAsCookieSession(specialistLogin, "HASLO2");
        using var coordinatorSession = await _fixture.Factory.LoginAsCookieSession(coordinatorLogin, "HASLO4");

        var partners = await specialistSession.Client.GetFromJsonAsync<List<OrderV2PartnerResponse>>("/api/orders-v2/partners");
        Assert.NotNull(partners);
        var seededPartner = Assert.Single(partners, x => x.Email == partnerEmail);
        Assert.Equal("Partner-Updated", seededPartner.LastName);
        Assert.Equal("+48 700 300 202", seededPartner.Phone);

        var warehousemen = await specialistSession.Client.GetFromJsonAsync<List<OrderV2WarehousemanResponse>>("/api/orders-v2/warehousemen");
        Assert.NotNull(warehousemen);
        Assert.Contains(warehousemen, x => x.Email == warehousemanEmail);

        var subcontractors = await coordinatorSession.Client.GetFromJsonAsync<List<OrderV2SubcontractorResponse>>("/api/orders-v2/subcontractors");
        Assert.NotNull(subcontractors);
        Assert.Contains(subcontractors, x => x.SubcontractorId == subcontractorId);

        var workers = await coordinatorSession.Client.GetFromJsonAsync<List<OrderV2WorkerResponse>>("/api/orders-v2/workers");
        Assert.NotNull(workers);
        Assert.Contains(workers, x => x.WorkerId == workerId);
    }

    private sealed record ContractSlotResponse(Guid ContractId, string Status, string PendingAcceptanceByRole);
    private sealed record ClientPartnershipListItemResponse(
        Guid PartnershipId,
        Guid ContractorAccountId,
        string ContractorCompanyName,
        bool IsArchived,
        ContractSlotResponse? Contract,
        bool OrderCreationAllowed,
        List<string> OrderCreationBlockReasons);

    private sealed record ForemanAvailabilityResponse(Guid ForemanId, string FullName, bool Selectable);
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
