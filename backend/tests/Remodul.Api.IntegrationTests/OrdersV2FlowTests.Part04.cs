using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json.Nodes;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Remodul.Collaboration.Infrastructure;
using Remodul.Iam.Infrastructure;
using Remodul.Orders.Infrastructure.OrdersV2;
using Remodul.Api.Infrastructure.Persistence;
using Remodul.Collaboration.Domain;
using Remodul.Iam.Application.Ports;
using Remodul.Iam.Domain;

namespace Remodul.Api.IntegrationTests;


public sealed partial class OrdersV2FlowTests
{
    [Fact]
    public async Task Coordinator_can_save_settlement_stage_with_worker_ids()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 2, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Lodz, ul. Robotnicza 10",
            sapNumber = "SAP-SETTLEMENT-WORKERS-1",
            executionDate = "2026-03-22",
        });
        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var submit = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData", content: null);
        Assert.Equal(HttpStatusCode.OK, submit.StatusCode);

        var createWorkerA = await coordinatorClient.PostAsJsonAsync("/api/orders-v2/workers", new
        {
            firstName = "Ala",
            lastName = "Monter",
            phone = "+48 700 111 223",
            email = $"settlement_worker_a_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, createWorkerA.StatusCode);
        var workerA = await createWorkerA.Content.ReadFromJsonAsync<OrderV2WorkerCreateResponse>();
        Assert.NotNull(workerA);

        var createWorkerB = await coordinatorClient.PostAsJsonAsync("/api/orders-v2/workers", new
        {
            firstName = "Ola",
            lastName = "Monter",
            phone = "+48 700 111 224",
            email = $"settlement_worker_b_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, createWorkerB.StatusCode);
        var workerB = await createWorkerB.Content.ReadFromJsonAsync<OrderV2WorkerCreateResponse>();
        Assert.NotNull(workerB);

        var settlementUpdate = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/stages/WRealizacji",
            new
            {
                demolitionAmount = "1500",
                workDocumentationPdf = "https://example.test/work-documentation-workers.pdf",
                invoiceIssued = "Tak",
                foremanWorkerId = workerA.WorkerId,
                workerIds = new[] { workerA.WorkerId, workerB.WorkerId },
            });

        Assert.Equal(HttpStatusCode.OK, settlementUpdate.StatusCode);
    }


    [Fact]
    public async Task Coordinator_cannot_save_settlement_stage_when_foreman_is_not_part_of_selected_workers()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Bydgoszcz, ul. Monterska 5",
            sapNumber = "SAP-SETTLEMENT-WORKERS-2",
            executionDate = "2026-03-23",
        });
        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var submit = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData", content: null);
        Assert.Equal(HttpStatusCode.OK, submit.StatusCode);

        var createWorkerA = await coordinatorClient.PostAsJsonAsync("/api/orders-v2/workers", new
        {
            firstName = "Iza",
            lastName = "Monter",
            phone = "+48 700 222 223",
            email = $"settlement_worker_c_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, createWorkerA.StatusCode);
        var workerA = await createWorkerA.Content.ReadFromJsonAsync<OrderV2WorkerCreateResponse>();
        Assert.NotNull(workerA);

        var createWorkerB = await coordinatorClient.PostAsJsonAsync("/api/orders-v2/workers", new
        {
            firstName = "Ela",
            lastName = "Monter",
            phone = "+48 700 222 224",
            email = $"settlement_worker_d_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, createWorkerB.StatusCode);
        var workerB = await createWorkerB.Content.ReadFromJsonAsync<OrderV2WorkerCreateResponse>();
        Assert.NotNull(workerB);

        var settlementUpdate = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/stages/WRealizacji",
            new
            {
                demolitionAmount = "1600",
                workDocumentationPdf = "https://example.test/work-documentation-workers-invalid.pdf",
                invoiceIssued = "Tak",
                foremanWorkerId = workerA.WorkerId,
                workerIds = new[] { workerB.WorkerId },
            });

        Assert.Equal(HttpStatusCode.BadRequest, settlementUpdate.StatusCode);
        var payload = await settlementUpdate.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("VALIDATION_CREW_REQUIRED", payload.Code);
    }


    [Fact]
    public async Task Coordinator_cannot_save_settlement_stage_with_subcontractor_worker_ids()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        var subcontractorToken = await Login(seeded.SubcontractorLogin, "HASLO5");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);
        using var subcontractorClient = CreateAuthedClient(subcontractorToken);

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Gdynia, ul. Zaokretowa 4",
            sapNumber = "SAP-SETTLEMENT-WORKERS-3",
            executionDate = "2026-03-24",
        });
        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var submit = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData", content: null);
        Assert.Equal(HttpStatusCode.OK, submit.StatusCode);

        var createOwnWorker = await subcontractorClient.PostAsJsonAsync("/api/orders-v2/subcontractor/workers", new
        {
            firstName = "Pod",
            lastName = "Monter",
            phone = "+48 700 333 444",
            email = $"settlement_sub_worker_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, createOwnWorker.StatusCode);
        var ownWorker = await createOwnWorker.Content.ReadFromJsonAsync<OrderV2WorkerResponse>();
        Assert.NotNull(ownWorker);

        var settlementUpdate = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/stages/WRealizacji",
            new
            {
                demolitionAmount = "1700",
                workDocumentationPdf = "https://example.test/work-documentation-workers-sub.pdf",
                invoiceIssued = "Tak",
                foremanWorkerId = ownWorker.WorkerId,
                workerIds = new[] { ownWorker.WorkerId },
            });

        Assert.Equal(HttpStatusCode.BadRequest, settlementUpdate.StatusCode);
        var payload = await settlementUpdate.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("VALIDATION_CREW_REQUIRED", payload.Code);
    }


    [Fact]
    public async Task Subcontractor_cannot_confirm_crew_without_required_foreman_and_workers()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        var subcontractorToken = await Login(seeded.SubcontractorLogin, "HASLO5");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);
        using var subcontractorClient = CreateAuthedClient(subcontractorToken);

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Szczecin, ul. Obsadowa 3",
            sapNumber = "SAP-CREW-1",
            executionDate = "2026-03-21",
        });
        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var submit = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData", content: null);
        Assert.Equal(HttpStatusCode.OK, submit.StatusCode);

        var assign = await coordinatorClient.PostAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/subcontractor-assignment", new
        {
            subcontractorId = seeded.SubcontractorId,
        });
        Assert.Equal(HttpStatusCode.OK, assign.StatusCode);

        var completeWithoutRequiredCrew = await subcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/subcontractor-assignment/complete",
            new
            {
                foremanWorkerId = Guid.Empty,
                workerIds = Array.Empty<Guid>(),
            });

        Assert.Equal(HttpStatusCode.BadRequest, completeWithoutRequiredCrew.StatusCode);
        var payload = await completeWithoutRequiredCrew.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("VALIDATION_CREW_REQUIRED", payload.Code);
    }


    [Fact]
    public async Task Tenant_scope_violation_for_worker_trying_to_update_client_stage()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var workerToken = await Login(seeded.WorkerLogin, "HASLO6");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var workerClient = CreateAuthedClient(workerToken);

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Poznan, ul. Rzemieslnicza 5",
            sapNumber = "SAP-DEN-1",
            executionDate = "2026-03-07",
        });

        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var updateStage = await workerClient.PutAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji", new
        {
            activityDescription = "Likwidacja",
            keysLocation = "Portiernia",
            oldTechnologyPdf = "https://example.test/old.pdf",
            newTechnologyPdf = "https://example.test/new.pdf",
            workGuidelines = "Bezpiecznie",
        });

        Assert.Equal(HttpStatusCode.Forbidden, updateStage.StatusCode);
        var payload = await updateStage.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("TENANT_SCOPE_VIOLATION", payload.Code);
    }


    [Fact]
    public async Task Tenant_scope_violation_when_outsider_coordinator_tries_to_assign_subcontractor()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 2, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var outsiderCoordinatorToken = await Login(seeded.OutsiderCoordinatorLogin, "HASLO8");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var outsiderCoordinatorClient = CreateAuthedClient(outsiderCoordinatorToken);

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Lodz, ul. Piotrkowska 18",
            sapNumber = "SAP-TEN-1",
            executionDate = "2026-03-10",
        });

        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var assign = await outsiderCoordinatorClient.PostAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/subcontractor-assignment", new
        {
            subcontractorId = seeded.SubcontractorId,
        });

        Assert.Equal(HttpStatusCode.Forbidden, assign.StatusCode);
        var payload = await assign.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("TENANT_SCOPE_VIOLATION", payload.Code);
    }

}


