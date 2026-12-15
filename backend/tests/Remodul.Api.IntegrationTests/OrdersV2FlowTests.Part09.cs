using System.Net;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Remodul.Api.Infrastructure.Persistence;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Api.IntegrationTests;

public sealed partial class OrdersV2FlowTests
{
    [Fact]
    public async Task Worker_foreman_sees_only_started_orders_where_he_is_assigned_as_foreman()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        var workerToken = await Login(seeded.WorkerLogin, "HASLO6");

        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);
        using var workerClient = CreateAuthedClient(workerToken);

        var workerForemanId = await ReadWorkerIdByEmail(seeded.WorkerLogin);
        var otherForemanId = Guid.NewGuid();

        await using (var scope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
            db.Set<OrderV2WorkerEntity>().Add(new OrderV2WorkerEntity
            {
                Id = otherForemanId,
                ContractorAccountId = seeded.ContractorTenantId,
                SubcontractorId = null,
                FirstName = "Ola",
                LastName = "Brygadzistka",
                Phone = "+48 700 100 200",
                Email = $"other_foreman_{Guid.NewGuid():N}@example.com",
                PasswordHash = null,
                IsActive = true,
                CreatedAt = DateTimeOffset.UtcNow,
            });
            await db.SaveChangesAsync();
        }

        async Task<Guid> CreateReadyOrder(string location, string sapNumber)
        {
            var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
            {
                orderType = "Demontaz",
                executorCompanyId = seeded.ContractorTenantId,
                partnerId = seeded.PartnerId,
                location,
                sapNumber,
                executionDate = "2026-03-17",
            });
            Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
            var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
            Assert.NotNull(created);

            var submitMinimum = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData", content: null);
            Assert.Equal(HttpStatusCode.OK, submitMinimum.StatusCode);

            var updateTechnical = await specialistClient.PutAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji", new
            {
                activityDescription = "Likwidacja",
                keysLocation = "U ochrony",
                oldTechnologyPdf = "https://example.test/old.pdf",
                newTechnologyPdf = "https://example.test/new.pdf",
                workGuidelines = "Maska FFP2",
                copperInstallationScope = "Czesciowy demontaz pionu",
                aggregatesLocation = "Dach, wysokosc ok. 4m",
                crewWorkLimitations = "Praca tylko 08:00-16:00",
                itemsToTake = "Rury miedziane",
                itemsToWarehouse = "Agregat 1x",
                additionalInformation = "Na miejscu bedzie kierownik lokalu",
            });
            Assert.Equal(HttpStatusCode.OK, updateTechnical.StatusCode);

            var markReady = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/CompleteTechnicalDataBefore72h", content: null);
            Assert.Equal(HttpStatusCode.OK, markReady.StatusCode);

            return created.OrderId;
        }

        var workerOrderId = await CreateReadyOrder("Warszawa, ul. Pracownika 1", "SAP-WORKER-1");
        var otherOrderId = await CreateReadyOrder("Warszawa, ul. Innego 2", "SAP-WORKER-2");

        var assignWorkerOrder = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{workerOrderId}/stages/ZbieranieInformacji",
            new
            {
                estimatedAmount = "2500",
                foremanWorkerId = workerForemanId,
                workerIds = new[] { workerForemanId },
            });
        Assert.Equal(HttpStatusCode.OK, assignWorkerOrder.StatusCode);

        var assignOtherOrder = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{otherOrderId}/stages/ZbieranieInformacji",
            new
            {
                estimatedAmount = "2600",
                foremanWorkerId = otherForemanId,
                workerIds = new[] { otherForemanId },
            });
        Assert.Equal(HttpStatusCode.OK, assignOtherOrder.StatusCode);

        var startExecution = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{workerOrderId}/transitions/StartExecution", content: null);
        Assert.Equal(HttpStatusCode.OK, startExecution.StatusCode);

        var orders = await workerClient.GetFromJsonAsync<List<OrderV2ListItemResponse>>("/api/orders-v2/orders");
        Assert.NotNull(orders);

        var visibleOrder = Assert.Single(orders);
        Assert.Equal(workerOrderId, visibleOrder.OrderId);
        Assert.Equal("GOTOWA_DO_STARTU", visibleOrder.ForemanWorkflowStatus);

        var workflow = await workerClient.GetFromJsonAsync<OrderV2ForemanWorkflowResponse>(
            $"/api/orders-v2/orders/{workerOrderId}/foreman-workflow");
        Assert.NotNull(workflow);
        Assert.Equal("GOTOWA_DO_STARTU", workflow.ForemanWorkflowStatus);
        Assert.Equal("todo", workflow.StepStatuses.Before);
        Assert.Equal("blocked", workflow.StepStatuses.During);
        Assert.Equal("blocked", workflow.StepStatuses.After);
        Assert.Equal("OpenBefore", workflow.NextAction);
        Assert.Equal("not_started", workflow.ForemanCompletionState);
        Assert.NotNull(workflow.BeforePartnerConfirmation);
        Assert.Equal("not_sent", workflow.BeforePartnerConfirmation.Status);
        Assert.Null(workflow.BeforePartnerConfirmation.SentAt);
        Assert.Null(workflow.BeforePartnerConfirmation.ConfirmedAt);
    }

    [Fact]
    public async Task Worker_foreman_can_submit_before_step_and_waits_for_coordinator_approval()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        var workerToken = await Login(seeded.WorkerLogin, "HASLO6");

        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);
        using var workerClient = CreateAuthedClient(workerToken);

        var workerForemanId = await ReadWorkerIdByEmail(seeded.WorkerLogin);

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Warszawa, ul. Startowa 3",
            sapNumber = "SAP-WORKER-START-1",
            executionDate = "2026-03-17",
        });
        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var submitMinimum = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData", content: null);
        Assert.Equal(HttpStatusCode.OK, submitMinimum.StatusCode);

        var updateTechnical = await specialistClient.PutAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji", new
        {
            activityDescription = "Likwidacja",
            keysLocation = "U ochrony",
            oldTechnologyPdf = "https://example.test/old.pdf",
            newTechnologyPdf = "https://example.test/new.pdf",
            workGuidelines = "Maska FFP2",
            copperInstallationScope = "Czesciowy demontaz pionu",
            aggregatesLocation = "Dach, wysokosc ok. 4m",
            crewWorkLimitations = "Praca tylko 08:00-16:00",
            itemsToTake = "Rury miedziane",
            itemsToWarehouse = string.Empty,
            additionalInformation = "Na miejscu bedzie kierownik lokalu",
        });
        Assert.Equal(HttpStatusCode.OK, updateTechnical.StatusCode);

        var markReady = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/CompleteTechnicalDataBefore72h", content: null);
        Assert.Equal(HttpStatusCode.OK, markReady.StatusCode);

        var assignWorkerOrder = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji",
            new
            {
                estimatedAmount = "2500",
                foremanWorkerId = workerForemanId,
                workerIds = new[] { workerForemanId },
            });
        Assert.Equal(HttpStatusCode.OK, assignWorkerOrder.StatusCode);

        var startExecution = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/StartExecution", content: null);
        Assert.Equal(HttpStatusCode.OK, startExecution.StatusCode);

        var beforePhotos = new[]
        {
            await UploadCompletedForemanMedia(workerClient, created.OrderId, "before", "worker-before-001", tagKind: "preset", tagValue: "wejscie"),
            await UploadCompletedForemanMedia(workerClient, created.OrderId, "before", "worker-before-002", tagKind: "preset", tagValue: "sala"),
            await UploadCompletedForemanMedia(workerClient, created.OrderId, "before", "worker-before-003", tagKind: "preset", tagValue: "otoczenie"),
        };

        var beforeSubmit = await workerClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-workflow/before/submit",
            CreateBeforeSubmitRequest(beforePhotos, mutationId: $"worker-before-submit-{Guid.NewGuid():N}"));
        Assert.Equal(HttpStatusCode.OK, beforeSubmit.StatusCode);

        var detailsAfterSubmit = await workerClient.GetFromJsonAsync<OrderV2StateResponse>($"/api/orders-v2/orders/{created.OrderId}");
        Assert.NotNull(detailsAfterSubmit);
        Assert.Equal("WRealizacji", detailsAfterSubmit.BusinessStatus);
        Assert.Equal("OCZEKUJE_AKCEPTACJI_KOORDYNATORA", detailsAfterSubmit.ForemanWorkflowStatus);

        var workflowAfterSubmit = await workerClient.GetFromJsonAsync<OrderV2ForemanWorkflowResponse>(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-workflow");
        Assert.NotNull(workflowAfterSubmit);
        Assert.Equal("OCZEKUJE_AKCEPTACJI_KOORDYNATORA", workflowAfterSubmit.ForemanWorkflowStatus);
        Assert.Equal("submitted", workflowAfterSubmit.StepStatuses.Before);
        Assert.Equal("blocked", workflowAfterSubmit.StepStatuses.During);
        Assert.Equal("blocked", workflowAfterSubmit.StepStatuses.After);
        Assert.Equal("CheckStatus", workflowAfterSubmit.NextAction);
        Assert.Equal("in_progress", workflowAfterSubmit.ForemanCompletionState);
        Assert.NotNull(workflowAfterSubmit.BeforePartnerConfirmation);
        Assert.Equal("pending", workflowAfterSubmit.BeforePartnerConfirmation.Status);
        Assert.False(string.IsNullOrWhiteSpace(workflowAfterSubmit.BeforePartnerConfirmation.SentAt));
        Assert.Null(workflowAfterSubmit.BeforePartnerConfirmation.ConfirmedAt);
        Assert.NotNull(workflowAfterSubmit.BeforeApproval);
        Assert.Equal("pending", workflowAfterSubmit.BeforeApproval.State);
        Assert.NotNull(workflowAfterSubmit.WorkflowProgress);
        Assert.Equal("before", workflowAfterSubmit.WorkflowProgress.CurrentStep);

        var workflowStatusAfterSubmit = await workerClient.GetFromJsonAsync<OrderV2ForemanWorkflowStatusResponse>(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-workflow/status");
        Assert.NotNull(workflowStatusAfterSubmit);
        Assert.Equal("OCZEKUJE_AKCEPTACJI_KOORDYNATORA", workflowStatusAfterSubmit.ForemanWorkflowStatus);
        Assert.Equal("CheckStatus", workflowStatusAfterSubmit.NextAction);
        Assert.Equal("in_progress", workflowStatusAfterSubmit.ForemanCompletionState);
        Assert.NotNull(workflowStatusAfterSubmit.BeforePartnerConfirmation);
        Assert.Equal("pending", workflowStatusAfterSubmit.BeforePartnerConfirmation.Status);
        Assert.NotNull(workflowStatusAfterSubmit.BeforeApproval);
        Assert.Equal("pending", workflowStatusAfterSubmit.BeforeApproval.State);
        Assert.NotNull(workflowStatusAfterSubmit.WorkflowProgress);
        Assert.Equal("before", workflowStatusAfterSubmit.WorkflowProgress.CurrentStep);
        Assert.Equal("coordinator", workflowStatusAfterSubmit.WaitingOwner);
        Assert.Equal("Oczekiwanie na decyzje koordynatora dla kroku PRZED.", workflowStatusAfterSubmit.WaitingReason);
        Assert.Equal(120, workflowStatusAfterSubmit.WaitingSlaMinutes);
    }

    [Fact]
    public async Task Worker_foreman_can_submit_after_step_and_order_enters_waiting_partner_state()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        var workerToken = await Login(seeded.WorkerLogin, "HASLO6");

        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);
        using var workerClient = CreateAuthedClient(workerToken);

        var workerForemanId = await ReadWorkerIdByEmail(seeded.WorkerLogin);

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Warszawa, ul. Zamkniecia 7",
            sapNumber = "SAP-WORKER-AFTER-1",
            executionDate = "2026-03-17",
        });
        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var submitMinimum = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData", content: null);
        Assert.Equal(HttpStatusCode.OK, submitMinimum.StatusCode);

        var updateTechnical = await specialistClient.PutAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji", new
        {
            activityDescription = "Likwidacja",
            keysLocation = "U ochrony",
            oldTechnologyPdf = "https://example.test/old.pdf",
            newTechnologyPdf = "https://example.test/new.pdf",
            workGuidelines = "Maska FFP2",
            copperInstallationScope = "Czesciowy demontaz pionu",
            aggregatesLocation = "Dach, wysokosc ok. 4m",
            crewWorkLimitations = "Praca tylko 08:00-16:00",
            itemsToTake = "Rury miedziane",
            itemsToWarehouse = "Agregat 1x",
            additionalInformation = "Na miejscu bedzie kierownik lokalu",
        });
        Assert.Equal(HttpStatusCode.OK, updateTechnical.StatusCode);

        var markReady = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/CompleteTechnicalDataBefore72h", content: null);
        Assert.Equal(HttpStatusCode.OK, markReady.StatusCode);

        var assignWorkerOrder = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji",
            new
            {
                estimatedAmount = "2500",
                foremanWorkerId = workerForemanId,
                workerIds = new[] { workerForemanId },
            });
        Assert.Equal(HttpStatusCode.OK, assignWorkerOrder.StatusCode);

        var startExecution = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/StartExecution", content: null);
        Assert.Equal(HttpStatusCode.OK, startExecution.StatusCode);

        await CompleteForemanBeforeStep(
            workerClient,
            coordinatorClient,
            created.OrderId,
            "worker-before-after-submit");

        await CompleteForemanDuringStep(
            workerClient,
            created.OrderId,
            objectId: "worker-after-object-001",
            mutationPrefix: "worker-after");

        var afterPhotos = new[]
        {
            await UploadCompletedForemanMedia(workerClient, created.OrderId, "after", "worker-after-001", tagKind: "preset", tagValue: "po-demontazu"),
            await UploadCompletedForemanMedia(workerClient, created.OrderId, "after", "worker-after-002", tagKind: "preset", tagValue: "czystosc"),
            await UploadCompletedForemanMedia(workerClient, created.OrderId, "after", "worker-after-003", tagKind: "preset", tagValue: "wyjscie"),
        };

        var afterSubmit = await workerClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-workflow/after/submit",
            CreateAfterSubmitRequest(afterPhotos, mutationId: $"worker-after-submit-{Guid.NewGuid():N}"));
        Assert.Equal(HttpStatusCode.OK, afterSubmit.StatusCode);

        var detailsAfterSubmit = await workerClient.GetFromJsonAsync<OrderV2StateResponse>($"/api/orders-v2/orders/{created.OrderId}");
        Assert.NotNull(detailsAfterSubmit);
        Assert.Equal("WRealizacji", detailsAfterSubmit.BusinessStatus);
        Assert.Equal("OCZEKUJE_AKCEPTACJI_KOORDYNATORA", detailsAfterSubmit.ForemanWorkflowStatus);
    }
}
