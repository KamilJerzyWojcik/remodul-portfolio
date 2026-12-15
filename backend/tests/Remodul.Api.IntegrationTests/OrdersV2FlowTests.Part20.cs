using System.Net;
using System.Net.Http.Json;
using System.Threading.Channels;
using Microsoft.AspNetCore.Http.Connections;
using Microsoft.AspNetCore.SignalR;
using Microsoft.AspNetCore.SignalR.Client;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Remodul.Api.Infrastructure.Persistence;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Api.IntegrationTests;

public sealed partial class OrdersV2FlowTests
{
    [Fact]
    public async Task Coordinator_realtime_subscription_receives_workflow_and_work_documentation_pdf_notifications()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        using var coordinatorSession = await LoginSession(seeded.CoordinatorLogin, "HASLO4");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorSession.Client);

        var orderId = await CreateRealtimeReadyOrder(seeded, specialistClient, coordinatorClient);
        await using var connection = BuildOrdersRealtimeConnection(coordinatorSession);
        var messages = Channel.CreateUnbounded<OrdersRealtimeMessage>();

        connection.On<OrdersRealtimeMessage>("OrderChanged", message =>
        {
            messages.Writer.TryWrite(message);
        });

        await connection.StartAsync();
        await connection.InvokeAsync("SubscribeOrder", orderId);

        var approveBefore = await coordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/foreman-workflow/before/decision",
            new
            {
                decision = "approved",
                note = string.Empty,
            });
        Assert.Equal(HttpStatusCode.OK, approveBefore.StatusCode);

        var workflowMessage = await ReadRealtimeMessage(messages.Reader);
        Assert.True(workflowMessage.EventId > 0);
        Assert.Equal(orderId, workflowMessage.OrderId);
        Assert.Equal("workflow", workflowMessage.ChangeKind);
        Assert.True(workflowMessage.WorkflowVersion.HasValue);
        Assert.False(string.IsNullOrWhiteSpace(workflowMessage.OccurredAtUtc));

        var generateGeneratedWorkDocumentation = await GenerateGeneratedWorkDocumentationPdf(coordinatorClient, orderId);
        Assert.Equal(HttpStatusCode.OK, generateGeneratedWorkDocumentation.StatusCode);

        var workDocumentationMessage = await ReadRealtimeMessage(
            messages.Reader,
            message => message.OrderId == orderId && message.ChangeKind == "work_documentation_pdf");
        Assert.True(workDocumentationMessage.EventId > workflowMessage.EventId);
        Assert.Equal(orderId, workDocumentationMessage.OrderId);
        Assert.Equal("work_documentation_pdf", workDocumentationMessage.ChangeKind);
        Assert.False(string.IsNullOrWhiteSpace(workDocumentationMessage.WorkDocumentationFingerprint));
        Assert.False(string.IsNullOrWhiteSpace(workDocumentationMessage.OccurredAtUtc));
    }

    [Fact]
    public async Task Coordinator_realtime_subscription_receives_modernization_protocol_notifications()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        using var specialistClient = await Login(seeded.SpecialistLogin, "HASLO2");
        using var coordinatorSession = await LoginSession(seeded.CoordinatorLogin, "HASLO4");
        using var coordinatorClient = CreateAuthedClient(coordinatorSession.Client);
        var orderId = await CreateOrderWithApprovedAfterDecision(seeded, specialistClient, coordinatorClient);

        await using var connection = BuildOrdersRealtimeConnection(coordinatorSession);
        var messages = Channel.CreateUnbounded<OrdersRealtimeMessage>();
        connection.On<OrdersRealtimeMessage>("OrderChanged", message =>
        {
            messages.Writer.TryWrite(message);
        });

        await connection.StartAsync();
        await connection.InvokeAsync("SubscribeOrder", orderId);

        var generate = await coordinatorClient.PostAsync(
            $"/api/orders-v2/orders/{orderId}/modernization-protocol/generate",
            content: null);
        Assert.Equal(HttpStatusCode.OK, generate.StatusCode);
        var generateMessage = await ReadRealtimeMessage(
            messages.Reader,
            message => message.OrderId == orderId && message.ChangeKind == "modernization_protocol");

        using var partnerClient = await Login(seeded.PartnerLogin, "HASLO-PARTNER");
        var upload = await UploadSignedModernizationProtocolPdf(partnerClient, orderId, "first.pdf");
        Assert.Equal(HttpStatusCode.OK, upload.StatusCode);
        var uploadMessage = await ReadRealtimeMessage(
            messages.Reader,
            message => message.OrderId == orderId && message.ChangeKind == "modernization_protocol");

        var revision = await coordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/modernization-protocol/request-revision",
            new { coordinatorComment = "Prosze doslac czytelniejsze zdjecie podpisu." });
        Assert.Equal(HttpStatusCode.OK, revision.StatusCode);
        var revisionMessage = await ReadRealtimeMessage(
            messages.Reader,
            message => message.OrderId == orderId && message.ChangeKind == "modernization_protocol");

        var secondUpload = await UploadSignedModernizationProtocolPdf(partnerClient, orderId, "second.pdf");
        Assert.Equal(HttpStatusCode.OK, secondUpload.StatusCode);
        _ = await ReadRealtimeMessage(
            messages.Reader,
            message => message.OrderId == orderId && message.ChangeKind == "modernization_protocol");

        var approve = await coordinatorClient.PostAsync(
            $"/api/orders-v2/orders/{orderId}/modernization-protocol/approve",
            content: null);
        Assert.Equal(HttpStatusCode.OK, approve.StatusCode);
        var approveMessage = await ReadRealtimeMessage(
            messages.Reader,
            message => message.OrderId == orderId && message.ChangeKind == "modernization_protocol");

        Assert.True(uploadMessage.EventId > generateMessage.EventId);
        Assert.True(revisionMessage.EventId > uploadMessage.EventId);
        Assert.True(approveMessage.EventId > revisionMessage.EventId);
        Assert.False(string.IsNullOrWhiteSpace(approveMessage.OccurredAtUtc));
    }

    [Fact]
    public async Task Partner_actor_inbox_receives_modernization_protocol_upload_and_approval_notifications()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        using var specialistClient = await Login(seeded.SpecialistLogin, "HASLO2");
        using var coordinatorSession = await LoginSession(seeded.CoordinatorLogin, "HASLO4");
        using var partnerSession = await LoginSession(seeded.PartnerLogin, "HASLO-PARTNER");
        using var coordinatorClient = CreateAuthedClient(coordinatorSession.Client);
        using var partnerClient = CreateAuthedClient(partnerSession.Client);
        var orderId = await CreateOrderWithApprovedAfterDecision(seeded, specialistClient, coordinatorClient);

        var generate = await coordinatorClient.PostAsync(
            $"/api/orders-v2/orders/{orderId}/modernization-protocol/generate",
            content: null);
        Assert.Equal(HttpStatusCode.OK, generate.StatusCode);

        await using var connection = BuildOrdersRealtimeConnection(partnerSession);
        var messages = Channel.CreateUnbounded<OrdersRealtimeMessage>();
        connection.On<OrdersRealtimeMessage>("OrderChanged", message =>
        {
            messages.Writer.TryWrite(message);
        });

        await connection.StartAsync();
        await connection.InvokeAsync("SubscribeActorInbox");

        var latestBeforeUpload = await ReadLatestRealtimeEventIdForOrder(orderId);
        var upload = await UploadSignedModernizationProtocolPdf(partnerClient, orderId, "partner-inbox.pdf");
        Assert.Equal(HttpStatusCode.OK, upload.StatusCode);
        var uploadMessage = await ReadRealtimeMessage(
            messages.Reader,
            message => message.OrderId == orderId
                && message.ChangeKind == "modernization_protocol"
                && message.EventId > latestBeforeUpload);

        var approve = await coordinatorClient.PostAsync(
            $"/api/orders-v2/orders/{orderId}/modernization-protocol/approve",
            content: null);
        Assert.Equal(HttpStatusCode.OK, approve.StatusCode);
        var approveMessage = await ReadRealtimeMessage(
            messages.Reader,
            message => message.OrderId == orderId
                && message.ChangeKind == "modernization_protocol"
                && message.EventId > uploadMessage.EventId);

        Assert.True(uploadMessage.EventId > 0);
        Assert.True(approveMessage.EventId > uploadMessage.EventId);
        Assert.False(string.IsNullOrWhiteSpace(approveMessage.OccurredAtUtc));
    }

    [Fact]
    public async Task Coordinator_actor_inbox_receives_workflow_notification_for_contractor_scoped_order()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        using var coordinatorSession = await LoginSession(seeded.CoordinatorLogin, "HASLO4");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorSession.Client);

        var orderId = await CreateRealtimeReadyOrder(seeded, specialistClient, coordinatorClient);
        await using var connection = BuildOrdersRealtimeConnection(coordinatorSession);
        var messages = Channel.CreateUnbounded<OrdersRealtimeMessage>();

        connection.On<OrdersRealtimeMessage>("OrderChanged", message =>
        {
            messages.Writer.TryWrite(message);
        });

        await connection.StartAsync();
        await connection.InvokeAsync("SubscribeActorInbox");

        var approveBefore = await coordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/foreman-workflow/before/decision",
            new
            {
                decision = "approved",
                note = string.Empty,
            });
        Assert.Equal(HttpStatusCode.OK, approveBefore.StatusCode);

        var workflowMessage = await ReadRealtimeMessage(messages.Reader);
        Assert.True(workflowMessage.EventId > 0);
        Assert.Equal(orderId, workflowMessage.OrderId);
        Assert.Equal("workflow", workflowMessage.ChangeKind);
        Assert.True(workflowMessage.WorkflowVersion.HasValue);
        Assert.False(string.IsNullOrWhiteSpace(workflowMessage.OccurredAtUtc));
    }

    [Fact]
    public async Task Worker_actor_inbox_receives_workflow_notification_when_coordinator_approves_before_step()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var workerSession = await LoginSession(seeded.WorkerLogin, "HASLO6");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var workerId = await ReadWorkerIdForLogin(seeded.WorkerLogin);
        var orderId = await CreateRealtimeReadyOrderForWorker(seeded, specialistClient, coordinatorClient, workerId);

        await using var connection = BuildOrdersRealtimeConnection(workerSession);
        var messages = Channel.CreateUnbounded<OrdersRealtimeMessage>();
        connection.On<OrdersRealtimeMessage>("OrderChanged", message =>
        {
            messages.Writer.TryWrite(message);
        });

        await connection.StartAsync();
        await connection.InvokeAsync("SubscribeActorInbox");

        var approveBefore = await coordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/foreman-workflow/before/decision",
            new
            {
                decision = "approved",
                note = string.Empty,
            });
        Assert.Equal(HttpStatusCode.OK, approveBefore.StatusCode);

        var workflowMessage = await ReadRealtimeMessage(messages.Reader);
        Assert.True(workflowMessage.EventId > 0);
        Assert.Equal(orderId, workflowMessage.OrderId);
        Assert.Equal("workflow", workflowMessage.ChangeKind);
        Assert.True(workflowMessage.WorkflowVersion.HasValue);
        Assert.False(string.IsNullOrWhiteSpace(workflowMessage.OccurredAtUtc));
    }

    [Fact]
    public async Task Worker_actor_inbox_receives_workflow_notification_when_coordinator_starts_execution()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var workerSession = await LoginSession(seeded.WorkerLogin, "HASLO6");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var workerId = await ReadWorkerIdForLogin(seeded.WorkerLogin);
        var orderId = await CreateOrderAssignedToWorkerBeforeExecution(seeded, specialistClient, coordinatorClient, workerId);

        await using var connection = BuildOrdersRealtimeConnection(workerSession);
        var messages = Channel.CreateUnbounded<OrdersRealtimeMessage>();
        connection.On<OrdersRealtimeMessage>("OrderChanged", message =>
        {
            messages.Writer.TryWrite(message);
        });

        await connection.StartAsync();
        await connection.InvokeAsync("SubscribeActorInbox");

        var startExecution = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{orderId}/transitions/StartExecution", content: null);
        Assert.Equal(HttpStatusCode.OK, startExecution.StatusCode);

        var workflowMessage = await ReadRealtimeMessage(messages.Reader);
        Assert.True(workflowMessage.EventId > 0);
        Assert.Equal(orderId, workflowMessage.OrderId);
        Assert.Equal("workflow", workflowMessage.ChangeKind);
        Assert.True(workflowMessage.WorkflowVersion.HasValue);
        Assert.False(string.IsNullOrWhiteSpace(workflowMessage.OccurredAtUtc));
    }

    [Fact]
    public async Task Subcontractor_actor_inbox_receives_workflow_notification_when_coordinator_approves_before_step()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var subcontractorSession = await LoginSession(seeded.SubcontractorLogin, "HASLO5");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);
        using var subcontractorClient = CreateAuthedClient(subcontractorSession.Client);

        var orderId = await CreateRealtimeReadyOrderForSubcontractor(
            seeded,
            specialistClient,
            coordinatorClient,
            subcontractorClient);

        await using var connection = BuildOrdersRealtimeConnection(subcontractorSession);
        var messages = Channel.CreateUnbounded<OrdersRealtimeMessage>();
        connection.On<OrdersRealtimeMessage>("OrderChanged", message =>
        {
            messages.Writer.TryWrite(message);
        });

        await connection.StartAsync();
        await connection.InvokeAsync("SubscribeActorInbox");

        var approveBefore = await coordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/foreman-workflow/before/decision",
            new
            {
                decision = "approved",
                note = string.Empty,
            });
        Assert.Equal(HttpStatusCode.OK, approveBefore.StatusCode);

        var workflowMessage = await ReadRealtimeMessage(messages.Reader);
        Assert.True(workflowMessage.EventId > 0);
        Assert.Equal(orderId, workflowMessage.OrderId);
        Assert.Equal("workflow", workflowMessage.ChangeKind);
        Assert.True(workflowMessage.WorkflowVersion.HasValue);
        Assert.False(string.IsNullOrWhiteSpace(workflowMessage.OccurredAtUtc));
    }

    [Fact]
    public async Task Subcontractor_actor_inbox_receives_workflow_notification_when_coordinator_approves_after_step()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var subcontractorSession = await LoginSession(seeded.SubcontractorLogin, "HASLO5");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);
        using var subcontractorClient = CreateAuthedClient(subcontractorSession.Client);

        var orderId = await CreateRealtimeReadyOrderForSubcontractor(
            seeded,
            specialistClient,
            coordinatorClient,
            subcontractorClient);
        await PrepareAfterWorkflowPendingForSubcontractor(orderId);

        await using var connection = BuildOrdersRealtimeConnection(subcontractorSession);
        var messages = Channel.CreateUnbounded<OrdersRealtimeMessage>();
        connection.On<OrdersRealtimeMessage>("OrderChanged", message =>
        {
            messages.Writer.TryWrite(message);
        });

        await connection.StartAsync();
        await connection.InvokeAsync("SubscribeActorInbox");

        var approveAfter = await coordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/foreman-workflow/after/decision",
            new
            {
                decision = "approved",
                note = string.Empty,
                mutationId = $"approve-after-{Guid.NewGuid():N}",
            });
        Assert.Equal(HttpStatusCode.OK, approveAfter.StatusCode);

        var workflowMessage = await ReadRealtimeMessage(messages.Reader);
        Assert.True(workflowMessage.EventId > 0);
        Assert.Equal(orderId, workflowMessage.OrderId);
        Assert.Equal("workflow", workflowMessage.ChangeKind);
        Assert.True(workflowMessage.WorkflowVersion.HasValue);
        Assert.False(string.IsNullOrWhiteSpace(workflowMessage.OccurredAtUtc));
    }

    [Fact]
    public async Task Coordinator_outside_scope_cannot_subscribe_to_order_stream()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var outsiderCoordinatorSession = await LoginSession(seeded.OutsiderCoordinatorLogin, "HASLO8");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var orderId = await CreateRealtimeReadyOrder(seeded, specialistClient, coordinatorClient);
        await using var connection = BuildOrdersRealtimeConnection(outsiderCoordinatorSession);

        await connection.StartAsync();
        var exception = await Assert.ThrowsAsync<HubException>(
            () => connection.InvokeAsync("SubscribeOrder", orderId));

        Assert.Contains("PERMISSION_DENIED", exception.Message, StringComparison.Ordinal);
    }

    [Fact]
    public async Task Coordinator_realtime_subscription_receives_workflow_notification_when_warehouseman_saves_receipt_slot()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        using var coordinatorSession = await LoginSession(seeded.CoordinatorLogin, "HASLO4");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorSession.Client);

        var warehouseman = await CreateWarehouseman(specialistClient, "warehouseman_realtime_receipt_slot");
        var visibleOrder = await CreateWarehousemanScopedOrder(
            seeded,
            specialistClient,
            coordinatorClient,
            warehouseman.WarehousemanId,
            "Warszawa, ul. Realtime Magazyn 10",
            "SAP-WAREHOUSEMAN-REALTIME-01",
            "2026-03-26",
            markReady: true,
            warehouseObjects: ["Regał przyjęcia"]);

        var objectId = await ReadFirstWarehouseObjectId(visibleOrder.OrderId);
        await SeedForemanDuringShots(visibleOrder.OrderId, objectId, "front", "left", "right", "back");
        await SeedK3AfterApproval(visibleOrder.OrderId, "approved");

        await using var connection = BuildOrdersRealtimeConnection(coordinatorSession);
        var messages = Channel.CreateUnbounded<OrdersRealtimeMessage>();
        connection.On<OrdersRealtimeMessage>("OrderChanged", message =>
        {
            messages.Writer.TryWrite(message);
        });

        await connection.StartAsync();
        await connection.InvokeAsync("SubscribeOrder", visibleOrder.OrderId);

        var warehousemanToken = await Login(warehouseman.Email, warehouseman.GeneratedPassword);
        using var warehousemanClient = CreateAuthedClient(warehousemanToken);
        await UploadWarehousemanReceiptSlot(
            warehousemanClient,
            visibleOrder.OrderId,
            objectId,
            "front",
            [0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10]);

        var workflowMessage = await ReadRealtimeMessage(messages.Reader);
        Assert.True(workflowMessage.EventId > 0);
        Assert.Equal(visibleOrder.OrderId, workflowMessage.OrderId);
        Assert.Equal("workflow", workflowMessage.ChangeKind);
        Assert.False(string.IsNullOrWhiteSpace(workflowMessage.OccurredAtUtc));
    }

    [Fact]
    public async Task Coordinator_realtime_subscription_receives_workflow_notifications_for_multiple_warehouseman_receipt_slot_saves()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        using var coordinatorSession = await LoginSession(seeded.CoordinatorLogin, "HASLO4");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorSession.Client);

        var warehouseman = await CreateWarehouseman(specialistClient, "warehouseman_realtime_receipt_slots_multi");
        var visibleOrder = await CreateWarehousemanScopedOrder(
            seeded,
            specialistClient,
            coordinatorClient,
            warehouseman.WarehousemanId,
            "Warszawa, ul. Realtime Magazyn 11",
            "SAP-WAREHOUSEMAN-REALTIME-02",
            "2026-03-27",
            markReady: true,
            warehouseObjects: ["Regał przyjęcia"]);

        var objectId = await ReadFirstWarehouseObjectId(visibleOrder.OrderId);
        await SeedForemanDuringShots(visibleOrder.OrderId, objectId, "front", "left", "right", "back");
        await SeedK3AfterApproval(visibleOrder.OrderId, "approved");

        await using var connection = BuildOrdersRealtimeConnection(coordinatorSession);
        var messages = Channel.CreateUnbounded<OrdersRealtimeMessage>();
        connection.On<OrdersRealtimeMessage>("OrderChanged", message =>
        {
            messages.Writer.TryWrite(message);
        });

        await connection.StartAsync();
        await connection.InvokeAsync("SubscribeOrder", visibleOrder.OrderId);

        var warehousemanToken = await Login(warehouseman.Email, warehouseman.GeneratedPassword);
        using var warehousemanClient = CreateAuthedClient(warehousemanToken);

        await UploadWarehousemanReceiptSlot(
            warehousemanClient,
            visibleOrder.OrderId,
            objectId,
            "front",
            [0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10]);
        var firstMessage = await ReadRealtimeMessage(messages.Reader);

        await UploadWarehousemanReceiptSlot(
            warehousemanClient,
            visibleOrder.OrderId,
            objectId,
            "left",
            [0x89, 0x50, 0x4E, 0x47]);
        var secondMessage = await ReadRealtimeMessage(messages.Reader);

        Assert.Equal(visibleOrder.OrderId, firstMessage.OrderId);
        Assert.True(firstMessage.EventId > 0);
        Assert.Equal("workflow", firstMessage.ChangeKind);
        Assert.Equal(visibleOrder.OrderId, secondMessage.OrderId);
        Assert.True(secondMessage.EventId > firstMessage.EventId);
        Assert.Equal("workflow", secondMessage.ChangeKind);
    }

    [Fact]
    public async Task Realtime_events_catch_up_returns_only_events_visible_to_current_actor()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        var workerToken = await Login(seeded.WorkerLogin, "HASLO6");
        var outsiderCoordinatorToken = await Login(seeded.OutsiderCoordinatorLogin, "HASLO8");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);
        using var workerClient = CreateAuthedClient(workerToken);
        using var outsiderClient = CreateAuthedClient(outsiderCoordinatorToken);

        var workerId = await ReadWorkerIdForLogin(seeded.WorkerLogin);
        var orderId = await CreateRealtimeReadyOrderForWorker(seeded, specialistClient, coordinatorClient, workerId);

        var workerCatchUp = await workerClient.GetFromJsonAsync<List<OrdersRealtimeMessage>>("/api/orders-v2/realtime/events?afterEventId=0");
        Assert.NotNull(workerCatchUp);
        var workerEvents = workerCatchUp
            .Where(message => message.OrderId == orderId && message.ChangeKind == "workflow")
            .ToList();
        Assert.NotEmpty(workerEvents);
        Assert.All(workerEvents, message => Assert.True(message.EventId > 0));
        Assert.Equal(workerEvents.Select(message => message.EventId).OrderBy(eventId => eventId), workerEvents.Select(message => message.EventId));

        var outsiderCatchUp = await outsiderClient.GetFromJsonAsync<List<OrdersRealtimeMessage>>("/api/orders-v2/realtime/events?afterEventId=0");
        Assert.NotNull(outsiderCatchUp);
        Assert.DoesNotContain(outsiderCatchUp, message => message.OrderId == orderId);
    }

    private async Task<Guid> CreateRealtimeReadyOrder(
        SeededOrdersV2Fixture seeded,
        HttpClient specialistClient,
        HttpClient coordinatorClient)
    {
        await EnsureActiveContract(seeded, templateDayOfWeek: 2, leadTimeDays: 7);

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Warszawa, ul. Realtime 9",
            sapNumber = $"SAP-REALTIME-{Guid.NewGuid():N}"[..20],
            executionDate = "2026-03-24",
        });
        var createPayload = await createResponse.Content.ReadAsStringAsync();
        Assert.True(createResponse.StatusCode == HttpStatusCode.Created, $"Create order failed: {(int)createResponse.StatusCode} {createResponse.StatusCode} {createPayload}");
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

        var workerResponse = await coordinatorClient.PostAsJsonAsync("/api/orders-v2/workers", new
        {
            firstName = "Jan",
            lastName = "Brygadzista",
            phone = "+48 700 100 100",
            email = $"realtime-worker-{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, workerResponse.StatusCode);
        var worker = await workerResponse.Content.ReadFromJsonAsync<OrderV2WorkerCreateResponse>();
        Assert.NotNull(worker);

        var updateCoordinator = await coordinatorClient.PutAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji", new
        {
            estimatedAmount = "2100",
            foremanWorkerId = worker.WorkerId,
            workerIds = new[] { worker.WorkerId },
            subcontractorId = string.Empty,
        });
        Assert.Equal(HttpStatusCode.OK, updateCoordinator.StatusCode);

        var startExecution = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/StartExecution", content: null);
        Assert.Equal(HttpStatusCode.OK, startExecution.StatusCode);

        var seedPendingWorkDocumentation = await _fixture.Client.PostAsync($"/api/test/orders-v2/orders/{created.OrderId}/seed-pending-foreman-before-work-documentation", content: null);
        Assert.Equal(HttpStatusCode.NoContent, seedPendingWorkDocumentation.StatusCode);

        return created.OrderId;
    }

    // Same as CreateRealtimeReadyOrder + drives the foreman work
    // documentation through K1/K2/K3 with both partner decisions set to
    // approved. This intentionally stops before the coordinator-generated
    // work-documentation PDF is approved.
    private async Task<Guid> CreateOrderWithApprovedAfterDecisionWithoutWorkDocumentationApproval(
        SeededOrdersV2Fixture seeded,
        HttpClient specialistClient,
        HttpClient coordinatorClient)
    {
        var orderId = await CreateRealtimeReadyOrder(seeded, specialistClient, coordinatorClient);

        var seedCompleted = await _fixture.Client.PostAsync(
            $"/api/test/orders-v2/orders/{orderId}/seed-complete-foreman-work-documentation",
            content: null);
        Assert.Equal(HttpStatusCode.NoContent, seedCompleted.StatusCode);

        return orderId;
    }

    // Same as CreateOrderWithApprovedAfterDecisionWithoutWorkDocumentationApproval
    // plus generated + approved coordinator work-documentation PDF. Use this when
    // the modernization protocol generate endpoint should clear all gates.
    private async Task<Guid> CreateOrderWithApprovedAfterDecision(
        SeededOrdersV2Fixture seeded,
        HttpClient specialistClient,
        HttpClient coordinatorClient)
    {
        var orderId = await CreateOrderWithApprovedAfterDecisionWithoutWorkDocumentationApproval(
            seeded,
            specialistClient,
            coordinatorClient);

        await EnsureWorkDocumentationReadyForModernizationProtocol(coordinatorClient, orderId);
        return orderId;
    }

    private static async Task EnsureWorkDocumentationReadyForModernizationProtocol(
        HttpClient coordinatorClient,
        Guid orderId)
    {
        var generateWorkDocumentation = await coordinatorClient.PostAsync(
            $"/api/orders-v2/orders/{orderId}/work-documentation/generated-pdf/generate",
            content: null);
        Assert.Equal(HttpStatusCode.OK, generateWorkDocumentation.StatusCode);

        var approveWorkDocumentation = await coordinatorClient.PostAsync(
            $"/api/orders-v2/orders/{orderId}/work-documentation/coordinator-approval",
            content: null);
        Assert.Equal(HttpStatusCode.OK, approveWorkDocumentation.StatusCode);
    }

    private async Task<Guid> CreateRealtimeReadyOrderForWorker(
        SeededOrdersV2Fixture seeded,
        HttpClient specialistClient,
        HttpClient coordinatorClient,
        Guid workerId)
    {
        var orderId = await CreateOrderAssignedToWorkerBeforeExecution(seeded, specialistClient, coordinatorClient, workerId);

        var startExecution = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{orderId}/transitions/StartExecution", content: null);
        Assert.Equal(HttpStatusCode.OK, startExecution.StatusCode);

        var seedPendingWorkDocumentation = await _fixture.Client.PostAsync($"/api/test/orders-v2/orders/{orderId}/seed-pending-foreman-before-work-documentation", content: null);
        Assert.Equal(HttpStatusCode.NoContent, seedPendingWorkDocumentation.StatusCode);

        return orderId;
    }

    private async Task<Guid> CreateOrderAssignedToWorkerBeforeExecution(
        SeededOrdersV2Fixture seeded,
        HttpClient specialistClient,
        HttpClient coordinatorClient,
        Guid workerId)
    {
        await EnsureActiveContract(seeded, templateDayOfWeek: 2, leadTimeDays: 7);

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Warszawa, ul. Realtime Worker 9",
            sapNumber = $"SAP-WORKER-RT-{Guid.NewGuid():N}"[..20],
            executionDate = "2026-03-24",
        });
        var createPayload = await createResponse.Content.ReadAsStringAsync();
        Assert.True(createResponse.StatusCode == HttpStatusCode.Created, $"Create order failed: {(int)createResponse.StatusCode} {createResponse.StatusCode} {createPayload}");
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

        var updateCoordinator = await coordinatorClient.PutAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji", new
        {
            estimatedAmount = "2100",
            foremanWorkerId = workerId,
            workerIds = new[] { workerId },
            subcontractorId = string.Empty,
        });
        Assert.Equal(HttpStatusCode.OK, updateCoordinator.StatusCode);

        return created.OrderId;
    }

    private async Task<Guid> CreateRealtimeReadyOrderForSubcontractor(
        SeededOrdersV2Fixture seeded,
        HttpClient specialistClient,
        HttpClient coordinatorClient,
        HttpClient subcontractorClient)
    {
        await EnsureActiveContract(seeded, templateDayOfWeek: 2, leadTimeDays: 7);

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Warszawa, ul. Realtime Subcontractor 9",
            sapNumber = $"SAP-SUB-RT-{Guid.NewGuid():N}"[..20],
            executionDate = "2026-03-24",
        });
        var createPayload = await createResponse.Content.ReadAsStringAsync();
        Assert.True(createResponse.StatusCode == HttpStatusCode.Created, $"Create order failed: {(int)createResponse.StatusCode} {createResponse.StatusCode} {createPayload}");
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

        var assign = await coordinatorClient.PostAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/subcontractor-assignment", new
        {
            subcontractorId = seeded.SubcontractorId,
        });
        Assert.Equal(HttpStatusCode.OK, assign.StatusCode);

        var updateCoordinator = await coordinatorClient.PutAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji", new
        {
            estimatedAmount = "2100",
        });
        Assert.Equal(HttpStatusCode.OK, updateCoordinator.StatusCode);

        await CompleteDelegatedSubcontractorCrew(created.OrderId, seeded, subcontractorClient);

        var startExecution = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/StartExecution", content: null);
        Assert.Equal(HttpStatusCode.OK, startExecution.StatusCode);

        var seedPendingWorkDocumentation = await _fixture.Client.PostAsync($"/api/test/orders-v2/orders/{created.OrderId}/seed-pending-foreman-before-work-documentation", content: null);
        Assert.Equal(HttpStatusCode.NoContent, seedPendingWorkDocumentation.StatusCode);

        return created.OrderId;
    }

    private async Task PrepareAfterWorkflowPendingForSubcontractor(Guid orderId)
    {
        var seedPendingAfter = await _fixture.Client.PostAsync(
            $"/api/test/orders-v2/orders/{orderId}/seed-deferred-foreman-cro-work-documentation",
            content: null);
        Assert.Equal(HttpStatusCode.NoContent, seedPendingAfter.StatusCode);
    }

    private async Task<Guid> ReadWorkerIdForLogin(string login)
    {
        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
        return await db.Set<OrderV2WorkerEntity>()
            .AsNoTracking()
            .Where(x => x.Email == login)
            .Select(x => x.Id)
            .SingleAsync();
    }

    private async Task<long> ReadLatestRealtimeEventIdForOrder(Guid orderId)
    {
        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
        return await db.Set<OrderV2RealtimeEventEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == orderId)
            .MaxAsync(x => (long?)x.Id)
            ?? 0;
    }

    private HubConnection BuildOrdersRealtimeConnection(AuthenticatedTestSession session)
        => new HubConnectionBuilder()
            .WithUrl(new Uri(_fixture.Client.BaseAddress!, "/hubs/orders-v2"), options =>
            {
                options.Headers.Add("Cookie", session.CookieHeader);
                options.Transports = HttpTransportType.LongPolling;
                options.HttpMessageHandlerFactory = _ => _fixture.Factory.Server.CreateHandler();
            })
            .Build();

    private static async Task<OrdersRealtimeMessage> ReadRealtimeMessage(
        ChannelReader<OrdersRealtimeMessage> reader,
        Func<OrdersRealtimeMessage, bool>? predicate = null)
    {
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(10));
        while (true)
        {
            var message = await reader.ReadAsync(timeout.Token);
            if (predicate is null || predicate(message))
                return message;
        }
    }

    private sealed record OrdersRealtimeMessage(
        long EventId,
        Guid OrderId,
        string ChangeKind,
        long? WorkflowVersion,
        string? WorkDocumentationFingerprint,
        string OccurredAtUtc);
}
