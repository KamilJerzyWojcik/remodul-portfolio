using System.Net;
using System.Net.Http.Json;
using System.Text.Json.Nodes;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Remodul.Api.Infrastructure.Persistence;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Api.IntegrationTests;

public sealed partial class OrdersV2FlowTests
{
    [Fact]
    public async Task Coordinator_timeline_returns_backend_owned_steps_and_snapshots()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var orderId = await CreateReadyForCoordinatorOrder(specialistClient, seeded, sapNumber: "SAP-TIMELINE-01");

        var response = await coordinatorClient.GetAsync($"/api/orders-v2/orders/{orderId}/coordinator-timeline");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var payload = await response.Content.ReadFromJsonAsync<JsonObject>();
        Assert.NotNull(payload);
        Assert.Equal(orderId, payload["orderId"]!.GetValue<Guid>());
        Assert.Equal("Gotowe72h", payload["businessStatus"]!.GetValue<string>());
        Assert.Equal("ZbieranieInformacji", payload["formStage"]!.GetValue<string>());
        Assert.Equal("warehouseObjects", payload["activeStepId"]!.GetValue<string>());

        var stepIds = payload["steps"]!.AsArray()
            .Select(step => step!["stepId"]!.GetValue<string>())
            .ToArray();
        Assert.Equal(
            [
                "waitingForSpecialistData",
                "exceptionDecision",
                "warehouseObjects",
                "estimate",
                "crewAssignment",
                "executionHandoff",
                "workDocumentationReview",
                "invoice",
                "paymentClose",
                "completed",
            ],
            stepIds);

        var activeSteps = payload["steps"]!.AsArray()
            .Where(step => step!["status"]!.GetValue<string>() == "active")
            .ToArray();
        var activeStep = Assert.Single(activeSteps);
        Assert.Equal("warehouseObjects", activeStep!["stepId"]!.GetValue<string>());

        Assert.NotEmpty(payload["decisionItems"]!.AsArray());
        Assert.True(payload["specialistSnapshot"]!["dataComplete"]!.GetValue<bool>());
        Assert.Equal("U ochrony", payload["specialistSnapshot"]!["keysLocation"]!.GetValue<string>());
        Assert.Equal("Agregat 1x", payload["specialistSnapshot"]!["itemsToWarehouse"]!.GetValue<string>());
        Assert.Equal("AwaitingWarehouseObjects", payload["coordinatorSnapshot"]!["coordinatorStage2State"]!.GetValue<string>());
        Assert.False(payload["coordinatorSnapshot"]!["dataComplete"]!.GetValue<bool>());
        Assert.Empty(payload["coordinatorSnapshot"]!["warehouseDeliveryObjects"]!.AsArray());
        Assert.False(payload["executionSnapshot"]!["workDocumentationReadyForSealing"]!.GetValue<bool>());
        Assert.False(payload["invoiceSnapshot"]!["invoiceIssued"]!.GetValue<bool>());
    }

    [Fact]
    public async Task Coordinator_timeline_moves_to_crew_assignment_after_estimate_only_save()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var orderId = await CreateReadyForCoordinatorOrder(specialistClient, seeded, sapNumber: "SAP-TIMELINE-ESTIMATE");

        var warehouseObjects = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/warehouse-delivery-objects",
            new[] { new { name = "Regal bialy 1" } });
        Assert.Equal(HttpStatusCode.OK, warehouseObjects.StatusCode);

        var saveEstimate = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/stages/ZbieranieInformacji",
            new { estimatedAmount = "2100" });
        Assert.Equal(HttpStatusCode.OK, saveEstimate.StatusCode);

        var response = await coordinatorClient.GetAsync($"/api/orders-v2/orders/{orderId}/coordinator-timeline");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var payload = await response.Content.ReadFromJsonAsync<JsonObject>();
        Assert.NotNull(payload);
        Assert.Equal("crewAssignment", payload["activeStepId"]!.GetValue<string>());
        Assert.Equal("2100", payload["coordinatorSnapshot"]!["estimatedAmount"]!.GetValue<string>());
        Assert.False(payload["coordinatorSnapshot"]!["dataComplete"]!.GetValue<bool>());
    }

    [Fact]
    public async Task Coordinator_timeline_prioritizes_execution_state_over_stale_exception_flag()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var orderId = await CreateReadyForCoordinatorOrder(specialistClient, seeded, sapNumber: "SAP-TIMELINE-STALE-EX");
        await ForceOrderRuntimeState(orderId, businessStatus: "WRealizacji", formStage: "WRealizacji", exceptionMode: true);

        var response = await coordinatorClient.GetAsync($"/api/orders-v2/orders/{orderId}/coordinator-timeline");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var payload = await response.Content.ReadFromJsonAsync<JsonObject>();
        Assert.NotNull(payload);
        Assert.Equal("workDocumentationReview", payload["activeStepId"]!.GetValue<string>());
        Assert.NotEqual("exceptionDecision", payload["activeStepId"]!.GetValue<string>());
    }

    [Fact]
    public async Task Coordinator_timeline_maps_execution_and_finance_events_to_their_steps()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var orderId = await CreateReadyForCoordinatorOrder(specialistClient, seeded, sapNumber: "SAP-TIMELINE-EVENTS");
        var expectedSteps = new Dictionary<string, string>
        {
            ["ForemanMediaCompleted"] = "workDocumentationReview",
            ["ForemanMediaTagsUpdated"] = "workDocumentationReview",
            ["ForemanBeforeSubmitted"] = "workDocumentationReview",
            ["ForemanBeforePartnerDecided"] = "workDocumentationReview",
            ["ForemanDuringObjectUpserted"] = "workDocumentationReview",
            ["ForemanDuringShotUpserted"] = "workDocumentationReview",
            ["ForemanDuringCompleted"] = "workDocumentationReview",
            ["ForemanDuringCroGasSaved"] = "workDocumentationReview",
            ["ForemanAfterSubmitted"] = "workDocumentationReview",
            ["ForemanAfterPartnerDecided"] = "workDocumentationReview",
            ["ForemanAfterFinalized"] = "workDocumentationReview",
            ["ForemanDuringExtraPhotoUploaded"] = "workDocumentationReview",
            ["ModernizationProtocolUpdated"] = "workDocumentationReview",
            ["SettlementSummaryUpdated"] = "invoice",
            ["SettlementPaymentMarked"] = "invoice",
            ["InvoiceStageUpdated"] = "invoice",
            ["InvoiceMarkedIssued"] = "invoice",
            ["InvoicePaymentNoteUpdated"] = "invoice",
            ["OrderClosed"] = "paymentClose",
        };
        await AddTimelineHistoryEntries(orderId, expectedSteps.Keys.ToArray());

        var response = await coordinatorClient.GetAsync($"/api/orders-v2/orders/{orderId}/coordinator-timeline");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var payload = await response.Content.ReadFromJsonAsync<JsonObject>();
        Assert.NotNull(payload);
        var decisionItems = payload["decisionItems"]!.AsArray()
            .Select(item => new
            {
                EventType = item!["eventType"]!.GetValue<string>(),
                StepId = item!["stepId"]!.GetValue<string>(),
            })
            .Where(item => expectedSteps.ContainsKey(item.EventType))
            .ToArray();

        Assert.Equal(expectedSteps.Count, decisionItems.Length);
        foreach (var item in decisionItems)
        {
            Assert.Equal(expectedSteps[item.EventType], item.StepId);
        }
    }

    [Fact]
    public async Task Coordinator_timeline_exposes_pending_k1_snapshot_and_workDocumentation_blocker()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        var foremanToken = await Login(seeded.SubcontractorLogin, "HASLO5");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);
        using var foremanClient = CreateAuthedClient(foremanToken);

        await EnsureActiveContract(seeded, templateDayOfWeek: 2, leadTimeDays: 7);

        var orderId = await CreatePartnerExecutionOrder(
            seeded,
            specialistClient,
            coordinatorClient,
            "Warszawa, ul. Timeline K1 25",
            "SAP-TIMELINE-K1",
            includeGeneratedWorkDocumentation: false,
            seedPendingBeforeReview: false);

        var assignSubcontractor = await coordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/subcontractor-assignment",
            new
            {
                subcontractorId = seeded.SubcontractorId,
            });
        Assert.Equal(HttpStatusCode.OK, assignSubcontractor.StatusCode);

        var beforePhotos = await Task.WhenAll(
            UploadCompletedForemanMedia(foremanClient, orderId, "before", $"before-timeline-{Guid.NewGuid():N}"),
            UploadCompletedForemanMedia(foremanClient, orderId, "before", $"before-timeline-{Guid.NewGuid():N}"),
            UploadCompletedForemanMedia(foremanClient, orderId, "before", $"before-timeline-{Guid.NewGuid():N}"));

        var submit = await foremanClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/foreman-workflow/before/submit",
            CreateBeforeSubmitRequest(beforePhotos, $"before-submit-{Guid.NewGuid():N}"));
        Assert.Equal(HttpStatusCode.OK, submit.StatusCode);

        var response = await coordinatorClient.GetAsync($"/api/orders-v2/orders/{orderId}/coordinator-timeline");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var payload = await response.Content.ReadFromJsonAsync<JsonObject>();
        Assert.NotNull(payload);
        Assert.Equal("workDocumentationReview", payload["activeStepId"]!.GetValue<string>());

        var foremanWorkflow = payload["executionSnapshot"]!["foremanWorkflow"]!.AsObject();
        Assert.Equal("pending_review", foremanWorkflow["before"]!["status"]!.GetValue<string>());
        Assert.Equal(3, foremanWorkflow["before"]!["photosCount"]!.GetValue<int>());
        Assert.NotNull(foremanWorkflow["before"]!["submittedAt"]);
        Assert.Equal("blocked", foremanWorkflow["during"]!["status"]!.GetValue<string>());
        Assert.Equal("blocked", foremanWorkflow["after"]!["status"]!.GetValue<string>());
        Assert.Contains(
            "FOREMAN_BEFORE_DECISION_REQUIRED",
            foremanWorkflow["blockers"]!.AsArray().Select(item => item!.GetValue<string>()));
        Assert.False(payload["executionSnapshot"]!["workDocumentationReadyForSealing"]!.GetValue<bool>());
    }

    [Fact]
    public async Task Coordinator_timeline_blocks_workDocumentation_until_foreman_finalizes_k3()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var orderId = await CreateReadyForCoordinatorOrder(specialistClient, seeded, sapNumber: "SAP-TIMELINE-K3-FINALIZE");
        await ForceOrderRuntimeState(orderId, businessStatus: "WRealizacji", formStage: "WRealizacji", exceptionMode: false);
        await ForceForemanWorkflowState(
            orderId,
            currentStep: "after",
            beforeStatus: "confirmed",
            duringStatus: "confirmed",
            afterStatus: "confirmed",
            beforeApprovalState: "approved");

        var response = await coordinatorClient.GetAsync($"/api/orders-v2/orders/{orderId}/coordinator-timeline");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var payload = await response.Content.ReadFromJsonAsync<JsonObject>();
        Assert.NotNull(payload);
        var foremanWorkflow = payload["executionSnapshot"]!["foremanWorkflow"]!.AsObject();
        Assert.Equal("approved", foremanWorkflow["before"]!["status"]!.GetValue<string>());
        Assert.Equal("complete", foremanWorkflow["during"]!["status"]!.GetValue<string>());
        Assert.Equal("approved", foremanWorkflow["after"]!["status"]!.GetValue<string>());
        Assert.Contains(
            "FOREMAN_FINALIZATION_REQUIRED",
            foremanWorkflow["blockers"]!.AsArray().Select(item => item!.GetValue<string>()));
    }

    [Fact]
    public async Task Coordinator_timeline_tracks_warehouseman_task_open_completed_and_cancelled_states()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var warehouseman = await CreateWarehouseman(specialistClient, "warehouseman_timeline_status");
        var completedOrder = await CreateWarehousemanScopedOrder(
            seeded,
            specialistClient,
            coordinatorClient,
            warehouseman.WarehousemanId,
            "Warszawa, ul. Timeline Magazyn 101",
            "SAP-TIMELINE-WAREHOUSEMAN-01",
            "2026-04-01",
            markReady: true,
            warehouseObjects: ["Regał timeline"]);
        await SetOrderBusinessStatus(completedOrder.OrderId, "Zamkniete");

        var openTimelineResponse = await coordinatorClient.GetAsync(
            $"/api/orders-v2/orders/{completedOrder.OrderId}/coordinator-timeline");
        Assert.Equal(HttpStatusCode.OK, openTimelineResponse.StatusCode);
        var openTimeline = await openTimelineResponse.Content.ReadFromJsonAsync<JsonObject>();
        Assert.NotNull(openTimeline);
        var openTask = openTimeline["executionSnapshot"]!["warehousemanTask"]!.AsObject();
        Assert.Equal("open", openTask["status"]!.GetValue<string>());
        Assert.True(openTask["canCancel"]!.GetValue<bool>());
        Assert.Equal(0, openTask["completedObjects"]!.GetValue<int>());
        Assert.Equal(1, openTask["totalObjects"]!.GetValue<int>());

        var objectId = await ReadFirstWarehouseObjectId(completedOrder.OrderId);
        await SeedForemanDuringShots(completedOrder.OrderId, objectId, "front", "left", "right", "back");
        await SeedK3AfterApproval(completedOrder.OrderId, "approved");

        var warehousemanToken = await Login(warehouseman.Email, warehouseman.GeneratedPassword);
        using var warehousemanClient = CreateAuthedClient(warehousemanToken);
        foreach (var slotKey in new[] { "front", "left", "right", "back", "nameplate" })
        {
            await UploadWarehousemanReceiptSlot(
                warehousemanClient,
                completedOrder.OrderId,
                objectId,
                slotKey,
                [0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10]);
        }

        var completeResponse = await warehousemanClient.PostAsync(
            $"/api/orders-v2/orders/{completedOrder.OrderId}/warehouseman-task/complete",
            content: null);
        Assert.True(
            completeResponse.StatusCode is HttpStatusCode.OK or HttpStatusCode.NoContent,
            $"expected 200 or 204, got {(int)completeResponse.StatusCode}");

        var completedTimelineResponse = await coordinatorClient.GetAsync(
            $"/api/orders-v2/orders/{completedOrder.OrderId}/coordinator-timeline");
        Assert.Equal(HttpStatusCode.OK, completedTimelineResponse.StatusCode);
        var completedTimeline = await completedTimelineResponse.Content.ReadFromJsonAsync<JsonObject>();
        Assert.NotNull(completedTimeline);
        var completedTask = completedTimeline["executionSnapshot"]!["warehousemanTask"]!.AsObject();
        Assert.Equal("completed", completedTask["status"]!.GetValue<string>());
        Assert.False(completedTask["canCancel"]!.GetValue<bool>());
        Assert.Equal(1, completedTask["completedObjects"]!.GetValue<int>());
        Assert.Equal(1, completedTask["totalObjects"]!.GetValue<int>());
        Assert.False(string.IsNullOrWhiteSpace(completedTask["completedAt"]!.GetValue<string>()));

        var cancelledOrder = await CreateWarehousemanScopedOrder(
            seeded,
            specialistClient,
            coordinatorClient,
            warehouseman.WarehousemanId,
            "Warszawa, ul. Timeline Magazyn 102",
            "SAP-TIMELINE-WAREHOUSEMAN-02",
            "2026-04-02",
            markReady: true,
            warehouseObjects: ["Regał anulowany"]);
        await SetOrderBusinessStatus(cancelledOrder.OrderId, "Zamkniete");

        var cancelResponse = await coordinatorClient.PostAsync(
            $"/api/orders-v2/orders/{cancelledOrder.OrderId}/warehouseman-task/cancel",
            content: null);
        Assert.True(
            cancelResponse.StatusCode is HttpStatusCode.OK or HttpStatusCode.NoContent,
            $"expected 200 or 204, got {(int)cancelResponse.StatusCode}");

        var cancelledTimelineResponse = await coordinatorClient.GetAsync(
            $"/api/orders-v2/orders/{cancelledOrder.OrderId}/coordinator-timeline");
        Assert.Equal(HttpStatusCode.OK, cancelledTimelineResponse.StatusCode);
        var cancelledTimeline = await cancelledTimelineResponse.Content.ReadFromJsonAsync<JsonObject>();
        Assert.NotNull(cancelledTimeline);
        var cancelledTask = cancelledTimeline["executionSnapshot"]!["warehousemanTask"]!.AsObject();
        Assert.Equal("cancelled", cancelledTask["status"]!.GetValue<string>());
        Assert.False(cancelledTask["canCancel"]!.GetValue<bool>());
        Assert.Equal(0, cancelledTask["completedObjects"]!.GetValue<int>());
        Assert.Equal(1, cancelledTask["totalObjects"]!.GetValue<int>());
        Assert.False(string.IsNullOrWhiteSpace(cancelledTask["cancelledAt"]!.GetValue<string>()));
    }

    [Fact]
    public async Task Coordinator_timeline_denies_specialist_role_even_when_order_is_in_scope()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        using var specialistClient = CreateAuthedClient(specialistToken);

        var orderId = await CreateReadyForCoordinatorOrder(specialistClient, seeded, sapNumber: "SAP-TIMELINE-ROLE");

        var response = await specialistClient.GetAsync($"/api/orders-v2/orders/{orderId}/coordinator-timeline");
        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);

        var payload = await response.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("PERMISSION_DENIED", payload.Code);
    }

    [Fact]
    public async Task Coordinator_timeline_returns_not_found_for_missing_order()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var response = await coordinatorClient.GetAsync($"/api/orders-v2/orders/{Guid.NewGuid()}/coordinator-timeline");
        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);

        var payload = await response.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("ORDER_NOT_FOUND", payload.Code);
    }

    [Fact]
    public async Task Coordinator_timeline_does_not_leak_foreign_tenant_order()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var outsiderCoordinatorToken = await Login(seeded.OutsiderCoordinatorLogin, "HASLO8");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var outsiderCoordinatorClient = CreateAuthedClient(outsiderCoordinatorToken);

        var orderId = await CreateReadyForCoordinatorOrder(specialistClient, seeded, sapNumber: "SAP-TIMELINE-TENANT");

        var response = await outsiderCoordinatorClient.GetAsync($"/api/orders-v2/orders/{orderId}/coordinator-timeline");
        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);

        var payload = await response.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("TENANT_SCOPE_VIOLATION", payload.Code);
    }

    private async Task<Guid> CreateReadyForCoordinatorOrder(
        HttpClient specialistClient,
        SeededOrdersV2Fixture seeded,
        string sapNumber)
    {
        await EnsureActiveContract(seeded, templateDayOfWeek: 2, leadTimeDays: 7);

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Warszawa, ul. Timeline 9",
            sapNumber,
            executionDate = "2026-03-10",
        });
        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var submitMinimum = await specialistClient.PostAsync(
            $"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData",
            content: null);
        Assert.Equal(HttpStatusCode.OK, submitMinimum.StatusCode);

        var createWarehouseman = await specialistClient.PostAsJsonAsync("/api/orders-v2/warehousemen", new
        {
            firstName = "Marek",
            lastName = "Magazyn",
            phone = "+48 500 300 201",
            email = $"warehouseman_timeline_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, createWarehouseman.StatusCode);
        var warehouseman = await createWarehouseman.Content.ReadFromJsonAsync<OrderV2WarehousemanCreateResponse>();
        Assert.NotNull(warehouseman);

        var updateStage = await specialistClient.PutAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji", new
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
            warehouseTransportRequired = true,
            itemsToWarehouse = "Agregat 1x",
            warehousemanId = warehouseman.WarehousemanId,
            additionalInformation = "Na miejscu bedzie kierownik lokalu",
        });
        Assert.Equal(HttpStatusCode.OK, updateStage.StatusCode);

        var markReady = await specialistClient.PostAsync(
            $"/api/orders-v2/orders/{created.OrderId}/transitions/CompleteTechnicalDataBefore72h",
            content: null);
        Assert.Equal(HttpStatusCode.OK, markReady.StatusCode);

        return created.OrderId;
    }

    private async Task ForceOrderRuntimeState(
        Guid orderId,
        string businessStatus,
        string formStage,
        bool exceptionMode)
    {
        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
        var order = await db.Set<OrderV2OrderEntity>().SingleAsync(x => x.Id == orderId);
        order.BusinessStatus = businessStatus;
        order.FormStage = formStage;
        order.ExceptionMode = exceptionMode;
        order.ExceptionJustification = exceptionMode ? "Historyczny tryb wyjatku pozostawiony po starcie realizacji" : null;
        order.UpdatedAt = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync();
    }

    private async Task ForceForemanWorkflowState(
        Guid orderId,
        string currentStep,
        string beforeStatus,
        string duringStatus,
        string afterStatus,
        string beforeApprovalState)
    {
        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
        var now = DateTimeOffset.UtcNow;
        var state = await db.Set<OrderV2ForemanWorkflowStateEntity>().SingleOrDefaultAsync(x => x.OrderId == orderId);
        if (state is null)
        {
            state = new OrderV2ForemanWorkflowStateEntity
            {
                OrderId = orderId,
                CreatedAt = now,
            };
            db.Set<OrderV2ForemanWorkflowStateEntity>().Add(state);
        }

        state.Version++;
        state.CurrentStep = currentStep;
        state.BeforeStatus = beforeStatus;
        state.DuringStatus = duringStatus;
        state.AfterStatus = afterStatus;
        state.BeforeApprovalState = beforeApprovalState;
        state.BeforeSubmittedAt = now.AddMinutes(-30);
        state.BeforeApprovedAt = now.AddMinutes(-20);
        state.BeforeApprovedByRole = "Koordynator";
        state.UpdatedAt = now;
        await db.SaveChangesAsync();
    }

    private async Task AddTimelineHistoryEntries(Guid orderId, params string[] eventTypes)
    {
        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
        var occurredAt = DateTimeOffset.UtcNow;
        for (var index = 0; index < eventTypes.Length; index++)
        {
            AddHistoryEntryWithPayloadMetadata(db, new OrderV2HistoryEntryEntity
            {
                Id = Guid.NewGuid(),
                OrderId = orderId,
                OccurredAt = occurredAt.AddSeconds(index),
                EventType = eventTypes[index],
                ActorRole = "Koordynator",
                ActorAccountId = null,
                PayloadJson = "{}",
            });
        }

        await db.SaveChangesAsync();
    }
}
