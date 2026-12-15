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
    public async Task Warehouseman_orders_list_returns_only_own_current_client_warehouse_orders()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var warehouseman = await CreateWarehouseman(specialistClient, "warehouseman_mobile_list");
        var otherWarehouseman = await CreateWarehouseman(specialistClient, "warehouseman_mobile_list_other");

        var visibleOrder = await CreateWarehousemanScopedOrder(
            seeded,
            specialistClient,
            coordinatorClient,
            warehouseman.WarehousemanId,
            "Warszawa, ul. Biezaca 10",
            "SAP-WAREHOUSEMAN-LIST-01",
            "2026-03-12",
            markReady: true,
            warehouseObjects: ["Regał biały"]);

        var notCurrentOrder = await CreateWarehousemanScopedOrder(
            seeded,
            specialistClient,
            coordinatorClient,
            warehouseman.WarehousemanId,
            "Warszawa, ul. Nieaktualna 11",
            "SAP-WAREHOUSEMAN-LIST-02",
            "2026-03-13",
            markReady: false);

        await SetOrderBusinessStatus(notCurrentOrder.OrderId, "DoUzupelnienia");

        await CreateWarehousemanScopedOrder(
            seeded,
            specialistClient,
            coordinatorClient,
            otherWarehouseman.WarehousemanId,
            "Warszawa, ul. Cudza 12",
            "SAP-WAREHOUSEMAN-LIST-03",
            "2026-03-14",
            markReady: true,
            warehouseObjects: ["Cudzy regał"]);

        var warehousemanToken = await Login(warehouseman.Email, warehouseman.GeneratedPassword);
        using var warehousemanClient = CreateAuthedClient(warehousemanToken);

        var response = await warehousemanClient.GetAsync("/api/orders-v2/orders");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var rows = await response.Content.ReadFromJsonAsync<List<WarehousemanOrdersListProjectionResponse>>();
        Assert.NotNull(rows);
        var row = Assert.Single(rows);
        Assert.Equal(visibleOrder.OrderId, row.OrderId);
        Assert.Equal("2026-03-12", row.ExecutionDate);
        Assert.Equal("Warszawa, ul. Biezaca 10", row.Location);
        Assert.Equal("Gotowe72h", row.BusinessStatus);
    }

    [Fact]
    public async Task Warehouseman_pwa_tasks_list_returns_lightweight_active_assignments_with_completion_progress()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var warehouseman = await CreateWarehouseman(specialistClient, "warehouseman_pwa_list");
        var otherWarehouseman = await CreateWarehouseman(specialistClient, "warehouseman_pwa_list_other");

        var visibleOrder = await CreateWarehousemanScopedOrder(
            seeded,
            specialistClient,
            coordinatorClient,
            warehouseman.WarehousemanId,
            "Warszawa, ul. PWA 10",
            "SAP-WAREHOUSEMAN-PWA-LIST-01",
            "2026-03-12",
            markReady: true,
            warehouseObjects: ["Regał biały", "Lada chłodnicza"]);

        await CreateWarehousemanScopedOrder(
            seeded,
            specialistClient,
            coordinatorClient,
            otherWarehouseman.WarehousemanId,
            "Warszawa, ul. PWA 11",
            "SAP-WAREHOUSEMAN-PWA-LIST-02",
            "2026-03-13",
            markReady: true,
            warehouseObjects: ["Cudzy regał"]);

        var warehousemanToken = await Login(warehouseman.Email, warehouseman.GeneratedPassword);
        using var warehousemanClient = CreateAuthedClient(warehousemanToken);

        var response = await warehousemanClient.GetAsync("/api/pwa/warehouseman/tasks");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var rows = await response.Content.ReadFromJsonAsync<List<WarehousemanPwaTaskListItemResponse>>();
        Assert.NotNull(rows);
        var row = Assert.Single(rows);
        Assert.Equal(visibleOrder.OrderId, row.OrderId);
        Assert.Equal("2026-03-12", row.ExecutionDate);
        Assert.Equal("Warszawa, ul. PWA 10", row.Location);
        Assert.Equal("open", row.WarehousemanTask.Status);
        Assert.False(row.WarehousemanTask.CanComplete);
        Assert.Equal(0, row.WarehousemanTask.CompletedObjects);
        Assert.Equal(2, row.WarehousemanTask.TotalObjects);
        Assert.Equal(0, row.WarehouseReceiptReadiness.ReadyObjects);
        Assert.Equal(0, row.WarehouseReceiptReadiness.InProgressObjects);
        Assert.Equal(2, row.WarehouseReceiptReadiness.BlockedObjects);
        Assert.Contains("foreman_required_photos", row.WarehouseReceiptReadiness.Blockers);
        Assert.DoesNotContain("k3_approval", row.WarehouseReceiptReadiness.Blockers);
    }

    [Fact]
    public async Task Warehouseman_pwa_tasks_ignore_disposal_objects_when_counting_and_listing_client_warehouse_work()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var warehouseman = await CreateWarehouseman(specialistClient, "warehouseman_pwa_disposal_filter");
        var visibleOrder = await CreateWarehousemanScopedOrder(
            seeded,
            specialistClient,
            coordinatorClient,
            warehouseman.WarehousemanId,
            "Warszawa, ul. PWA Filtr 10",
            "SAP-WAREHOUSEMAN-PWA-DISPOSAL-FILTER",
            "2026-03-15",
            markReady: false);

        var replaceObjectsResponse = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{visibleOrder.OrderId}/warehouse-delivery-objects",
            new object[]
            {
                new { name = "Regał biały", quantity = 1, transportToWarehouse = true },
                new { name = "Stare kasetony", quantity = 2, transportToWarehouse = false },
            });
        Assert.Equal(HttpStatusCode.OK, replaceObjectsResponse.StatusCode);

        var markReadyResponse = await specialistClient.PostAsync(
            $"/api/orders-v2/orders/{visibleOrder.OrderId}/transitions/CompleteTechnicalDataBefore72h",
            content: null);
        Assert.Equal(HttpStatusCode.OK, markReadyResponse.StatusCode);

        var warehousemanToken = await Login(warehouseman.Email, warehouseman.GeneratedPassword);
        using var warehousemanClient = CreateAuthedClient(warehousemanToken);

        var listResponse = await warehousemanClient.GetAsync("/api/pwa/warehouseman/tasks");
        Assert.Equal(HttpStatusCode.OK, listResponse.StatusCode);
        var rows = await listResponse.Content.ReadFromJsonAsync<List<WarehousemanPwaTaskListItemResponse>>();
        Assert.NotNull(rows);
        var row = Assert.Single(rows);
        Assert.Equal(1, row.WarehousemanTask.TotalObjects);
        Assert.Equal(1, row.WarehouseReceiptReadiness.BlockedObjects);

        var detailResponse = await warehousemanClient.GetAsync($"/api/pwa/warehouseman/tasks/{visibleOrder.OrderId}");
        Assert.Equal(HttpStatusCode.OK, detailResponse.StatusCode);
        var detail = await detailResponse.Content.ReadFromJsonAsync<WarehousemanPwaTaskDetailsResponse>();
        Assert.NotNull(detail);
        var warehouseObject = Assert.Single(detail.Objects);
        Assert.Equal("Regał biały", warehouseObject.Name);
        Assert.DoesNotContain(detail.Objects, item => item.Name.Contains("Stare kasetony", StringComparison.Ordinal));
    }

    [Fact]
    public async Task Warehouseman_pwa_tasks_list_keeps_closed_order_until_task_is_completed_or_cancelled()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var warehouseman = await CreateWarehouseman(specialistClient, "warehouseman_pwa_closed_list");
        var closedOrder = await CreateWarehousemanScopedOrder(
            seeded,
            specialistClient,
            coordinatorClient,
            warehouseman.WarehousemanId,
            "Warszawa, ul. Zamknieta 80",
            "SAP-WAREHOUSEMAN-CLOSED-LIST-01",
            "2026-03-28",
            markReady: true,
            warehouseObjects: ["Regał zamknięty"]);
        await SetOrderBusinessStatus(closedOrder.OrderId, "Zamkniete");

        var cancelledOrder = await CreateWarehousemanScopedOrder(
            seeded,
            specialistClient,
            coordinatorClient,
            warehouseman.WarehousemanId,
            "Warszawa, ul. Odwolana 81",
            "SAP-WAREHOUSEMAN-CLOSED-LIST-02",
            "2026-03-29",
            markReady: true,
            warehouseObjects: ["Regał odwołany"]);
        await SetOrderBusinessStatus(cancelledOrder.OrderId, "Odwolane");

        var warehousemanToken = await Login(warehouseman.Email, warehouseman.GeneratedPassword);
        using var warehousemanClient = CreateAuthedClient(warehousemanToken);

        var listResponse = await warehousemanClient.GetAsync("/api/pwa/warehouseman/tasks");
        Assert.Equal(HttpStatusCode.OK, listResponse.StatusCode);
        var rows = await listResponse.Content.ReadFromJsonAsync<List<WarehousemanPwaTaskListItemResponse>>();
        Assert.NotNull(rows);
        var row = Assert.Single(rows);
        Assert.Equal(closedOrder.OrderId, row.OrderId);
        Assert.Equal("open", row.WarehousemanTask.Status);

        var cancelResponse = await coordinatorClient.PostAsync(
            $"/api/orders-v2/orders/{closedOrder.OrderId}/warehouseman-task/cancel",
            content: null);
        Assert.True(
            cancelResponse.StatusCode is HttpStatusCode.OK or HttpStatusCode.NoContent,
            $"expected 200 or 204, got {(int)cancelResponse.StatusCode}");

        var repeatedCancelResponse = await coordinatorClient.PostAsync(
            $"/api/orders-v2/orders/{closedOrder.OrderId}/warehouseman-task/cancel",
            content: null);
        Assert.True(
            repeatedCancelResponse.StatusCode is HttpStatusCode.OK or HttpStatusCode.NoContent,
            $"expected idempotent 200 or 204, got {(int)repeatedCancelResponse.StatusCode}");

        var afterCancelListResponse = await warehousemanClient.GetAsync("/api/pwa/warehouseman/tasks");
        Assert.Equal(HttpStatusCode.OK, afterCancelListResponse.StatusCode);
        var afterCancelRows = await afterCancelListResponse.Content.ReadFromJsonAsync<List<WarehousemanPwaTaskListItemResponse>>();
        Assert.NotNull(afterCancelRows);
        Assert.Empty(afterCancelRows);

        var cancelledTaskDetail = await warehousemanClient.GetAsync($"/api/pwa/warehouseman/tasks/{closedOrder.OrderId}");
        Assert.Equal(HttpStatusCode.Forbidden, cancelledTaskDetail.StatusCode);

        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
        var cancelEvent = await db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == closedOrder.OrderId && x.EventType == "WarehousemanTaskCancelledByCoordinator")
            .OrderByDescending(x => x.OccurredAt)
            .FirstOrDefaultAsync();
        Assert.NotNull(cancelEvent);
        var payload = JsonNode.Parse(cancelEvent.PayloadJson)!.AsObject();
        Assert.Equal(warehouseman.WarehousemanId, payload["warehousemanId"]!.GetValue<Guid>());
        Assert.Equal(0, payload["completedObjects"]!.GetValue<int>());
        Assert.Equal(1, payload["totalObjects"]!.GetValue<int>());
        Assert.False(string.IsNullOrWhiteSpace(payload["cancelledAtUtc"]!.GetValue<string>()));
    }

    [Fact]
    public async Task Coordinator_warehouseman_task_cancel_enforces_role_scope_and_assignment_preconditions()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        var outsiderCoordinatorToken = await Login(seeded.OutsiderCoordinatorLogin, "HASLO8");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);
        using var outsiderCoordinatorClient = CreateAuthedClient(outsiderCoordinatorToken);

        var warehouseman = await CreateWarehouseman(specialistClient, "warehouseman_cancel_security");
        var order = await CreateWarehousemanScopedOrder(
            seeded,
            specialistClient,
            coordinatorClient,
            warehouseman.WarehousemanId,
            "Warszawa, ul. Cancel Security 90",
            "SAP-WAREHOUSEMAN-CANCEL-SECURITY-01",
            "2026-03-30",
            markReady: true,
            warehouseObjects: ["Regał bezpieczeństwa"]);

        var wrongRoleResponse = await specialistClient.PostAsync(
            $"/api/orders-v2/orders/{order.OrderId}/warehouseman-task/cancel",
            content: null);
        Assert.Equal(HttpStatusCode.Forbidden, wrongRoleResponse.StatusCode);

        var foreignTenantResponse = await outsiderCoordinatorClient.PostAsync(
            $"/api/orders-v2/orders/{order.OrderId}/warehouseman-task/cancel",
            content: null);
        Assert.Equal(HttpStatusCode.Forbidden, foreignTenantResponse.StatusCode);

        var notClosedResponse = await coordinatorClient.PostAsync(
            $"/api/orders-v2/orders/{order.OrderId}/warehouseman-task/cancel",
            content: null);
        Assert.Equal(HttpStatusCode.Conflict, notClosedResponse.StatusCode);
        var notClosedPayload = await notClosedResponse.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(notClosedPayload);
        Assert.Equal("WAREHOUSEMAN_TASK_CANCEL_NOT_READY", notClosedPayload.Code);

        var createNoAssignmentResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Warszawa, ul. Bez Magazynu 91",
            sapNumber = "SAP-WAREHOUSEMAN-CANCEL-NO-ASSIGNMENT",
            executionDate = "2026-03-31",
        });
        Assert.Equal(HttpStatusCode.Created, createNoAssignmentResponse.StatusCode);
        var noAssignmentOrder = await createNoAssignmentResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(noAssignmentOrder);

        var noAssignmentResponse = await coordinatorClient.PostAsync(
            $"/api/orders-v2/orders/{noAssignmentOrder.OrderId}/warehouseman-task/cancel",
            content: null);
        Assert.Equal(HttpStatusCode.Conflict, noAssignmentResponse.StatusCode);
        var noAssignmentPayload = await noAssignmentResponse.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(noAssignmentPayload);
        Assert.Equal("WAREHOUSEMAN_TASK_NOT_ASSIGNED", noAssignmentPayload.Code);
    }

    [Fact]
    public async Task Warehouseman_pwa_task_detail_returns_only_own_active_assignment_with_warehouse_objects()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var warehouseman = await CreateWarehouseman(specialistClient, "warehouseman_pwa_detail");
        var otherWarehouseman = await CreateWarehouseman(specialistClient, "warehouseman_pwa_detail_other");

        var visibleOrder = await CreateWarehousemanScopedOrder(
            seeded,
            specialistClient,
            coordinatorClient,
            warehouseman.WarehousemanId,
            "Warszawa, ul. PWA Detail 10",
            "SAP-WAREHOUSEMAN-PWA-DETAIL-01",
            "2026-03-16",
            markReady: true,
            warehouseObjects: ["Regał biały", "Lada chłodnicza"]);

        var hiddenOrder = await CreateWarehousemanScopedOrder(
            seeded,
            specialistClient,
            coordinatorClient,
            otherWarehouseman.WarehousemanId,
            "Warszawa, ul. PWA Detail 11",
            "SAP-WAREHOUSEMAN-PWA-DETAIL-02",
            "2026-03-17",
            markReady: true,
            warehouseObjects: ["Cudzy regał"]);

        var warehousemanToken = await Login(warehouseman.Email, warehouseman.GeneratedPassword);
        using var warehousemanClient = CreateAuthedClient(warehousemanToken);

        var detailResponse = await warehousemanClient.GetAsync($"/api/pwa/warehouseman/tasks/{visibleOrder.OrderId}");
        Assert.Equal(HttpStatusCode.OK, detailResponse.StatusCode);

        var details = await detailResponse.Content.ReadFromJsonAsync<WarehousemanPwaTaskDetailsResponse>();
        Assert.NotNull(details);
        Assert.Equal(visibleOrder.OrderId, details.OrderId);
        Assert.Equal("2026-03-16", details.ExecutionDate);
        Assert.Equal("Warszawa, ul. PWA Detail 10", details.Location);
        Assert.Equal(2, details.Objects.Count);
        Assert.Equal("Regał biały", details.Objects[0].Name);
        Assert.Equal("empty", details.Objects[0].ReceiptSeriesStatus);
        Assert.Equal("blocked", details.Objects[0].WarehouseReceiptGateStatus);
        Assert.Equal("Lada chłodnicza", details.Objects[1].Name);

        var hiddenResponse = await warehousemanClient.GetAsync($"/api/pwa/warehouseman/tasks/{hiddenOrder.OrderId}");
        Assert.Equal(HttpStatusCode.Forbidden, hiddenResponse.StatusCode);
    }

    [Fact]
    public async Task Warehouseman_order_detail_is_scoped_to_own_current_client_warehouse_order_and_returns_warehouse_objects()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var warehouseman = await CreateWarehouseman(specialistClient, "warehouseman_mobile_detail");
        var otherWarehouseman = await CreateWarehouseman(specialistClient, "warehouseman_mobile_detail_other");

        var visibleOrder = await CreateWarehousemanScopedOrder(
            seeded,
            specialistClient,
            coordinatorClient,
            warehouseman.WarehousemanId,
            "Warszawa, ul. Obiektowa 15",
            "SAP-WAREHOUSEMAN-DETAIL-01",
            "2026-03-15",
            markReady: true,
            warehouseObjects: ["Regał biały", "Lada chłodnicza"]);

        var hiddenOrder = await CreateWarehousemanScopedOrder(
            seeded,
            specialistClient,
            coordinatorClient,
            otherWarehouseman.WarehousemanId,
            "Warszawa, ul. Obiektowa 16",
            "SAP-WAREHOUSEMAN-DETAIL-02",
            "2026-03-16",
            markReady: true,
            warehouseObjects: ["Szafa ekspozycyjna"]);

        var warehousemanToken = await Login(warehouseman.Email, warehouseman.GeneratedPassword);
        using var warehousemanClient = CreateAuthedClient(warehousemanToken);

        var detailResponse = await warehousemanClient.GetAsync($"/api/orders-v2/orders/{visibleOrder.OrderId}");
        Assert.Equal(HttpStatusCode.OK, detailResponse.StatusCode);
        var details = await detailResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(details);
        Assert.NotNull(details.StageData?.DataCollection?.WarehouseDeliveryObjects);
        Assert.Equal(2, details.StageData.DataCollection.WarehouseDeliveryObjects.Count);
        Assert.Equal("Regał biały", details.StageData.DataCollection.WarehouseDeliveryObjects[0].Name);
        Assert.Equal("Lada chłodnicza", details.StageData.DataCollection.WarehouseDeliveryObjects[1].Name);

        var hiddenResponse = await warehousemanClient.GetAsync($"/api/orders-v2/orders/{hiddenOrder.OrderId}");
        Assert.Equal(HttpStatusCode.Forbidden, hiddenResponse.StatusCode);
        var hiddenPayload = await hiddenResponse.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(hiddenPayload);
        Assert.Equal("TENANT_SCOPE_VIOLATION", hiddenPayload.Code);
    }

    [Fact]
    public async Task Warehouseman_object_detail_is_scoped_to_own_current_client_warehouse_object_and_returns_empty_photo_sections_by_default()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var warehouseman = await CreateWarehouseman(specialistClient, "warehouseman_mobile_object_detail");
        var otherWarehouseman = await CreateWarehouseman(specialistClient, "warehouseman_mobile_object_detail_other");

        var visibleOrder = await CreateWarehousemanScopedOrder(
            seeded,
            specialistClient,
            coordinatorClient,
            warehouseman.WarehousemanId,
            "Warszawa, ul. Obiektowa 30",
            "SAP-WAREHOUSEMAN-OBJECT-01",
            "2026-03-18",
            markReady: true,
            warehouseObjects: ["Regał wejściowy", "Lada przyjęć"]);

        var hiddenOrder = await CreateWarehousemanScopedOrder(
            seeded,
            specialistClient,
            coordinatorClient,
            otherWarehouseman.WarehousemanId,
            "Warszawa, ul. Obiektowa 31",
            "SAP-WAREHOUSEMAN-OBJECT-02",
            "2026-03-19",
            markReady: true,
            warehouseObjects: ["Szafa ukryta"]);

        var warehousemanToken = await Login(warehouseman.Email, warehouseman.GeneratedPassword);
        using var warehousemanClient = CreateAuthedClient(warehousemanToken);
        var visibleObjectId = await ReadFirstWarehouseObjectId(visibleOrder.OrderId);
        var hiddenObjectId = await ReadFirstWarehouseObjectId(hiddenOrder.OrderId);

        var detailResponse = await warehousemanClient.GetAsync(
            $"/api/orders-v2/orders/{visibleOrder.OrderId}/warehouseman-objects/{visibleObjectId}");
        Assert.Equal(HttpStatusCode.OK, detailResponse.StatusCode);

        var detail = await detailResponse.Content.ReadFromJsonAsync<WarehousemanObjectDetailResponse>();
        Assert.NotNull(detail);
        Assert.Equal(visibleOrder.OrderId, detail.OrderId);
        Assert.Equal("Regał wejściowy", detail.Name);
        Assert.Equal("Magazyn klienta", detail.Tag);
        Assert.Equal(0, detail.ForemanDemolitionPhotos.Count);
        Assert.Equal(5, detail.WarehouseReceiptSlots.Count);
        Assert.All(detail.WarehouseReceiptSlots, slot =>
        {
            Assert.Null(slot.MediaId);
            Assert.Null(slot.PreviewUrl);
        });
        Assert.Equal("empty", detail.WarehouseReceiptSeries.Status);
        Assert.Equal(0, detail.WarehouseReceiptSeries.CompletedSlots);
        Assert.Equal(5, detail.WarehouseReceiptSeries.TotalSlots);
        Assert.Equal("blocked", detail.WarehouseReceiptGate.Status);
        Assert.Contains("foreman_required_photos", detail.WarehouseReceiptGate.Blockers);
        Assert.DoesNotContain("k3_approval", detail.WarehouseReceiptGate.Blockers);
        Assert.Equal("not_submitted", detail.WarehouseReceiptGate.K3Approval.Status);

        var hiddenResponse = await warehousemanClient.GetAsync(
            $"/api/orders-v2/orders/{hiddenOrder.OrderId}/warehouseman-objects/{hiddenObjectId}");
        Assert.Equal(HttpStatusCode.Forbidden, hiddenResponse.StatusCode);

        var hiddenPayload = await hiddenResponse.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(hiddenPayload);
        Assert.Equal("TENANT_SCOPE_VIOLATION", hiddenPayload.Code);
    }

    [Fact]
    public async Task Warehouseman_object_detail_returns_foreman_receipt_gate_with_missing_required_shots()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var warehouseman = await CreateWarehouseman(specialistClient, "warehouseman_mobile_gate_read");
        var visibleOrder = await CreateWarehousemanScopedOrder(
            seeded,
            specialistClient,
            coordinatorClient,
            warehouseman.WarehousemanId,
            "Warszawa, ul. Gate 40",
            "SAP-WAREHOUSEMAN-GATE-READ-01",
            "2026-03-21",
            markReady: true,
            warehouseObjects: ["Regał wejściowy"]);

        var objectId = await ReadFirstWarehouseObjectId(visibleOrder.OrderId);
        await SeedForemanDuringShots(visibleOrder.OrderId, objectId, "front", "left");

        var warehousemanToken = await Login(warehouseman.Email, warehouseman.GeneratedPassword);
        using var warehousemanClient = CreateAuthedClient(warehousemanToken);

        var detailResponse = await warehousemanClient.GetAsync(
            $"/api/orders-v2/orders/{visibleOrder.OrderId}/warehouseman-objects/{objectId}");
        Assert.Equal(HttpStatusCode.OK, detailResponse.StatusCode);

        var detail = await detailResponse.Content.ReadFromJsonAsync<WarehousemanObjectDetailResponse>();
        Assert.NotNull(detail);
        Assert.Equal(2, detail.ForemanDemolitionPhotos.Count);
        Assert.Equal("blocked", detail.ForemanReceiptGate.Status);
        Assert.Equal(2, detail.ForemanReceiptGate.RequiredShotsCompleted);
        Assert.Equal(4, detail.ForemanReceiptGate.RequiredShotsTotal);
        Assert.Equal(["back", "right"], detail.ForemanReceiptGate.MissingShotKeys.OrderBy(x => x).ToArray());
        Assert.Equal("blocked", detail.WarehouseReceiptGate.Status);
        Assert.Contains("foreman_required_photos", detail.WarehouseReceiptGate.Blockers);
        Assert.DoesNotContain("k3_approval", detail.WarehouseReceiptGate.Blockers);
        Assert.Equal("not_submitted", detail.WarehouseReceiptGate.K3Approval.Status);
    }

    [Fact]
    public async Task Warehouseman_receipt_slot_upload_is_blocked_until_foreman_required_shots_are_complete()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var warehouseman = await CreateWarehouseman(specialistClient, "warehouseman_mobile_gate_write");
        var visibleOrder = await CreateWarehousemanScopedOrder(
            seeded,
            specialistClient,
            coordinatorClient,
            warehouseman.WarehousemanId,
            "Warszawa, ul. Gate 41",
            "SAP-WAREHOUSEMAN-GATE-WRITE-01",
            "2026-03-22",
            markReady: true,
            warehouseObjects: ["Regał przyjęcia"]);

        var objectId = await ReadFirstWarehouseObjectId(visibleOrder.OrderId);
        await SeedForemanDuringShots(visibleOrder.OrderId, objectId, "front", "left", "right");

        var warehousemanToken = await Login(warehouseman.Email, warehouseman.GeneratedPassword);
        using var warehousemanClient = CreateAuthedClient(warehousemanToken);
        using var content = new ByteArrayContent([0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10]);
        content.Headers.ContentType = new System.Net.Http.Headers.MediaTypeHeaderValue("image/jpeg");

        var response = await warehousemanClient.PutAsync(
            $"/api/orders-v2/orders/{visibleOrder.OrderId}/warehouseman-objects/{objectId}/receipt-slots/front/content",
            content);
        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);

        var payload = await response.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("WAREHOUSEMAN_RECEIPT_BLOCKED_BY_FOREMAN_INCOMPLETE_OBJECT", payload.Code);
    }

    [Fact]
    public async Task Warehouseman_receipt_slot_upload_succeeds_after_demolition_without_partner_k3()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var warehouseman = await CreateWarehouseman(specialistClient, "warehouseman_mobile_k3_gate_write");
        var visibleOrder = await CreateWarehousemanScopedOrder(
            seeded,
            specialistClient,
            coordinatorClient,
            warehouseman.WarehousemanId,
            "Warszawa, ul. Gate K3 41",
            "SAP-WAREHOUSEMAN-GATE-K3-WRITE-01",
            "2026-03-22",
            markReady: true,
            warehouseObjects: ["Regał przyjęcia"]);

        var objectId = await ReadFirstWarehouseObjectId(visibleOrder.OrderId);
        await SeedForemanDuringShots(visibleOrder.OrderId, objectId, "front", "left", "right", "back");

        var warehousemanToken = await Login(warehouseman.Email, warehouseman.GeneratedPassword);
        using var warehousemanClient = CreateAuthedClient(warehousemanToken);

        var detailResponse = await warehousemanClient.GetAsync(
            $"/api/orders-v2/orders/{visibleOrder.OrderId}/warehouseman-objects/{objectId}");
        Assert.Equal(HttpStatusCode.OK, detailResponse.StatusCode);
        var detail = await detailResponse.Content.ReadFromJsonAsync<WarehousemanObjectDetailResponse>();
        Assert.NotNull(detail);
        Assert.Equal("ready", detail.WarehouseReceiptGate.Status);
        Assert.Empty(detail.WarehouseReceiptGate.Blockers);
        Assert.Equal(4, detail.WarehouseReceiptGate.ForemanRequiredPhotos.Completed);
        Assert.Empty(detail.WarehouseReceiptGate.ForemanRequiredPhotos.MissingShotKeys);
        Assert.Equal("not_submitted", detail.WarehouseReceiptGate.K3Approval.Status);

        var upload = await UploadWarehousemanReceiptSlot(
            warehousemanClient,
            visibleOrder.OrderId,
            objectId,
            "front",
            [0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10]);
        Assert.False(string.IsNullOrWhiteSpace(upload.MediaId));
    }

    [Fact]
    public async Task Warehouseman_object_detail_receipt_gate_is_ready_after_required_foreman_shots_and_k3_approved()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var warehouseman = await CreateWarehouseman(specialistClient, "warehouseman_mobile_k3_gate_ready");
        var visibleOrder = await CreateWarehousemanScopedOrder(
            seeded,
            specialistClient,
            coordinatorClient,
            warehouseman.WarehousemanId,
            "Warszawa, ul. Gate K3 44",
            "SAP-WAREHOUSEMAN-GATE-K3-READY-01",
            "2026-03-25",
            markReady: true,
            warehouseObjects: ["Regał przyjęcia"]);

        var objectId = await ReadFirstWarehouseObjectId(visibleOrder.OrderId);
        await SeedForemanDuringShots(visibleOrder.OrderId, objectId, "front", "left", "right", "back");
        await SeedK3AfterApproval(visibleOrder.OrderId, "approved");

        var warehousemanToken = await Login(warehouseman.Email, warehouseman.GeneratedPassword);
        using var warehousemanClient = CreateAuthedClient(warehousemanToken);

        var detailResponse = await warehousemanClient.GetAsync(
            $"/api/orders-v2/orders/{visibleOrder.OrderId}/warehouseman-objects/{objectId}");
        Assert.Equal(HttpStatusCode.OK, detailResponse.StatusCode);

        var detail = await detailResponse.Content.ReadFromJsonAsync<WarehousemanObjectDetailResponse>();
        Assert.NotNull(detail);
        Assert.Equal("ready", detail.WarehouseReceiptGate.Status);
        Assert.Empty(detail.WarehouseReceiptGate.Blockers);
        Assert.Equal(4, detail.WarehouseReceiptGate.ForemanRequiredPhotos.Completed);
        Assert.Equal(4, detail.WarehouseReceiptGate.ForemanRequiredPhotos.Total);
        Assert.Empty(detail.WarehouseReceiptGate.ForemanRequiredPhotos.MissingShotKeys);
        Assert.Equal("confirmed", detail.WarehouseReceiptGate.K3Approval.Status);
        Assert.NotNull(detail.WarehouseReceiptGate.K3Approval.ConfirmedAt);
        Assert.Equal("Partner", detail.WarehouseReceiptGate.K3Approval.ApprovedByRole);
    }

    [Fact]
    public async Task Test_seed_deferred_foreman_work_documentation_links_required_shots_to_warehouse_object()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var warehouseman = await CreateWarehouseman(specialistClient, "warehouseman_seed_linked_shots");
        var visibleOrder = await CreateWarehousemanScopedOrder(
            seeded,
            specialistClient,
            coordinatorClient,
            warehouseman.WarehousemanId,
            "Warszawa, ul. Seed Gate 44",
            "SAP-WAREHOUSEMAN-SEED-GATE",
            "2026-03-25",
            markReady: true,
            warehouseObjects: ["Regał przyjęcia"]);

        var objectId = await ReadFirstWarehouseObjectId(visibleOrder.OrderId);
        var seedPendingAfter = await _fixture.Client.PostAsync(
            $"/api/test/orders-v2/orders/{visibleOrder.OrderId}/seed-deferred-foreman-cro-work-documentation",
            content: null);
        Assert.Equal(HttpStatusCode.NoContent, seedPendingAfter.StatusCode);

        var warehousemanToken = await Login(warehouseman.Email, warehouseman.GeneratedPassword);
        using var warehousemanClient = CreateAuthedClient(warehousemanToken);

        var detailResponse = await warehousemanClient.GetAsync(
            $"/api/orders-v2/orders/{visibleOrder.OrderId}/warehouseman-objects/{objectId}");
        Assert.Equal(HttpStatusCode.OK, detailResponse.StatusCode);

        var detail = await detailResponse.Content.ReadFromJsonAsync<WarehousemanObjectDetailResponse>();
        Assert.NotNull(detail);
        Assert.Equal("ready", detail.WarehouseReceiptGate.Status);
        Assert.Empty(detail.WarehouseReceiptGate.Blockers);
        Assert.Equal(4, detail.WarehouseReceiptGate.ForemanRequiredPhotos.Completed);
        Assert.Equal(4, detail.WarehouseReceiptGate.ForemanRequiredPhotos.Total);
        Assert.Empty(detail.WarehouseReceiptGate.ForemanRequiredPhotos.MissingShotKeys);
    }

    [Fact]
    public async Task Warehouseman_receipt_slot_upload_replaces_previous_file_and_updates_object_detail_series()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var warehouseman = await CreateWarehouseman(specialistClient, "warehouseman_mobile_receipt_slot");
        var visibleOrder = await CreateWarehousemanScopedOrder(
            seeded,
            specialistClient,
            coordinatorClient,
            warehouseman.WarehousemanId,
            "Warszawa, ul. Przyjec 50",
            "SAP-WAREHOUSEMAN-RECEIPT-01",
            "2026-03-20",
            markReady: true,
            warehouseObjects: ["Regał przyjęcia"]);

        var warehousemanToken = await Login(warehouseman.Email, warehouseman.GeneratedPassword);
        using var warehousemanClient = CreateAuthedClient(warehousemanToken);
        var objectId = await ReadFirstWarehouseObjectId(visibleOrder.OrderId);
        await SeedForemanDuringShots(visibleOrder.OrderId, objectId, "front", "left", "right", "back");
        var firstUpload = await UploadWarehousemanReceiptSlot(
            warehousemanClient,
            visibleOrder.OrderId,
            objectId,
            "front",
            [0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10]);
        Assert.True(File.Exists(firstUpload.StoredPath));

        var firstDetailResponse = await warehousemanClient.GetAsync(
            $"/api/orders-v2/orders/{visibleOrder.OrderId}/warehouseman-objects/{objectId}");
        Assert.Equal(HttpStatusCode.OK, firstDetailResponse.StatusCode);
        var firstDetail = await firstDetailResponse.Content.ReadFromJsonAsync<WarehousemanObjectDetailResponse>();
        Assert.NotNull(firstDetail);
        Assert.Equal("in_progress", firstDetail.WarehouseReceiptSeries.Status);
        Assert.Equal(1, firstDetail.WarehouseReceiptSeries.CompletedSlots);
        var firstFrontSlot = Assert.Single(firstDetail.WarehouseReceiptSlots.Where(slot => slot.SlotKey == "front"));
        Assert.Equal(firstUpload.MediaId, firstFrontSlot.MediaId);
        Assert.Equal("complete", firstFrontSlot.Status);
        Assert.Equal(
            $"/api/orders-v2/orders/{visibleOrder.OrderId}/warehouseman-objects/{objectId}/receipt-slots/front/preview",
            firstFrontSlot.PreviewUrl);

        var previewResponse = await warehousemanClient.GetAsync(
            $"/api/orders-v2/orders/{visibleOrder.OrderId}/warehouseman-objects/{objectId}/receipt-slots/front/preview");
        Assert.Equal(HttpStatusCode.OK, previewResponse.StatusCode);
        Assert.Equal("image/jpeg", previewResponse.Content.Headers.ContentType?.MediaType);
        Assert.Equal([0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10], await previewResponse.Content.ReadAsByteArrayAsync());

        var replacementUpload = await UploadWarehousemanReceiptSlot(
            warehousemanClient,
            visibleOrder.OrderId,
            objectId,
            "front",
            [0x89, 0x50, 0x4E, 0x47]);
        Assert.False(File.Exists(firstUpload.StoredPath));
        Assert.True(File.Exists(replacementUpload.StoredPath));

        var secondDetailResponse = await warehousemanClient.GetAsync(
            $"/api/orders-v2/orders/{visibleOrder.OrderId}/warehouseman-objects/{objectId}");
        Assert.Equal(HttpStatusCode.OK, secondDetailResponse.StatusCode);
        var secondDetail = await secondDetailResponse.Content.ReadFromJsonAsync<WarehousemanObjectDetailResponse>();
        Assert.NotNull(secondDetail);
        Assert.Equal("in_progress", secondDetail.WarehouseReceiptSeries.Status);
        Assert.Equal(1, secondDetail.WarehouseReceiptSeries.CompletedSlots);
        var secondFrontSlot = Assert.Single(secondDetail.WarehouseReceiptSlots.Where(slot => slot.SlotKey == "front"));
        Assert.Equal(replacementUpload.MediaId, secondFrontSlot.MediaId);
        Assert.NotEqual(firstUpload.MediaId, secondFrontSlot.MediaId);
        Assert.Equal("complete", secondFrontSlot.Status);

        var replacementPreviewResponse = await warehousemanClient.GetAsync(
            $"/api/orders-v2/orders/{visibleOrder.OrderId}/warehouseman-objects/{objectId}/receipt-slots/front/preview");
        Assert.Equal(HttpStatusCode.OK, replacementPreviewResponse.StatusCode);
        Assert.Equal("image/png", replacementPreviewResponse.Content.Headers.ContentType?.MediaType);
        Assert.Equal([0x89, 0x50, 0x4E, 0x47], await replacementPreviewResponse.Content.ReadAsByteArrayAsync());
    }

    [Fact]
    public async Task Coordinator_foreman_workflow_returns_warehouseman_receipt_series_per_object()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var warehouseman = await CreateWarehouseman(specialistClient, "warehouseman_workDocumentation_receipt_series");
        var visibleOrder = await CreateWarehousemanScopedOrder(
            seeded,
            specialistClient,
            coordinatorClient,
            warehouseman.WarehousemanId,
            "Warszawa, ul. Dokumentacja prac 70",
            "SAP-WAREHOUSEMAN-WORK_DOCUMENTATION-01",
            "2026-03-25",
            markReady: true,
            warehouseObjects: ["Regał przyjęcia"]);

        var objectId = await ReadFirstWarehouseObjectId(visibleOrder.OrderId);
        await SeedForemanDuringShots(visibleOrder.OrderId, objectId, "front", "left", "right", "back");
        var warehousemanToken = await Login(warehouseman.Email, warehouseman.GeneratedPassword);
        using var warehousemanClient = CreateAuthedClient(warehousemanToken);

        await UploadWarehousemanReceiptSlot(
            warehousemanClient,
            visibleOrder.OrderId,
            objectId,
            "front",
            [0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10]);
        await UploadWarehousemanReceiptSlot(
            warehousemanClient,
            visibleOrder.OrderId,
            objectId,
            "left",
            [0x89, 0x50, 0x4E, 0x47]);

        var workflowResponse = await coordinatorClient.GetAsync(
            $"/api/orders-v2/orders/{visibleOrder.OrderId}/foreman-workflow");
        Assert.Equal(HttpStatusCode.OK, workflowResponse.StatusCode);

        var workflow = await workflowResponse.Content.ReadFromJsonAsync<OrderV2ForemanWorkflowResponse>();
        Assert.NotNull(workflow);
        var workDocumentationObject = Assert.Single(workflow.DuringObjects ?? []);
        Assert.Equal(objectId.ToString(), workDocumentationObject.ObjectId);
        Assert.NotNull(workDocumentationObject.WarehouseReceiptSeries);
        Assert.Equal("in_progress", workDocumentationObject.WarehouseReceiptSeries!.Status);
        Assert.Equal(2, workDocumentationObject.WarehouseReceiptSeries.CompletedSlots);
        Assert.Equal(5, workDocumentationObject.WarehouseReceiptSeries.TotalSlots);
        Assert.NotNull(workDocumentationObject.WarehouseReceiptSlots);
        Assert.Equal(5, workDocumentationObject.WarehouseReceiptSlots!.Count);

        var completedSlots = workDocumentationObject.WarehouseReceiptSlots
            .Where(slot => string.Equals(slot.Status, "complete", StringComparison.Ordinal))
            .OrderBy(slot => slot.SlotKey, StringComparer.Ordinal)
            .ToList();
        Assert.Equal(["front", "left"], completedSlots.Select(slot => slot.SlotKey).ToArray());
        Assert.All(completedSlots, slot => Assert.False(string.IsNullOrWhiteSpace(slot.PreviewUrl)));

        var coordinatorPreviewResponse = await coordinatorClient.GetAsync(
            $"/api/orders-v2/orders/{visibleOrder.OrderId}/warehouseman-objects/{objectId}/receipt-slots/front/preview");
        Assert.Equal(HttpStatusCode.OK, coordinatorPreviewResponse.StatusCode);
        Assert.Equal("image/jpeg", coordinatorPreviewResponse.Content.Headers.ContentType?.MediaType);
        Assert.Equal([0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10], await coordinatorPreviewResponse.Content.ReadAsByteArrayAsync());

        var emptySlots = workDocumentationObject.WarehouseReceiptSlots
            .Where(slot => string.Equals(slot.Status, "empty", StringComparison.Ordinal))
            .OrderBy(slot => slot.SlotKey, StringComparer.Ordinal)
            .ToList();
        Assert.Equal(["back", "nameplate", "right"], emptySlots.Select(slot => slot.SlotKey).ToArray());
    }

    [Fact]
    public async Task Warehouseman_can_complete_task_after_all_objects_have_complete_receipt_series_and_task_becomes_read_only()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var warehouseman = await CreateWarehouseman(specialistClient, "warehouseman_mobile_complete_task");
        var visibleOrder = await CreateWarehousemanScopedOrder(
            seeded,
            specialistClient,
            coordinatorClient,
            warehouseman.WarehousemanId,
            "Warszawa, ul. Finalna 60",
            "SAP-WAREHOUSEMAN-COMPLETE-01",
            "2026-03-24",
            markReady: true,
            warehouseObjects: ["Regał A", "Regał B"]);

        var objectIds = await ReadWarehouseObjectIds(visibleOrder.OrderId);
        foreach (var objectId in objectIds)
        {
            await SeedForemanDuringShots(visibleOrder.OrderId, objectId, "front", "left", "right", "back");
        }
        var warehousemanToken = await Login(warehouseman.Email, warehouseman.GeneratedPassword);
        using var warehousemanClient = CreateAuthedClient(warehousemanToken);

        foreach (var objectId in objectIds)
        {
            foreach (var slotKey in new[] { "front", "left", "right", "back", "nameplate" })
            {
                await UploadWarehousemanReceiptSlot(
                    warehousemanClient,
                    visibleOrder.OrderId,
                    objectId,
                    slotKey,
                    [0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10]);
            }
        }

        var completeResponse = await warehousemanClient.PostAsync(
            $"/api/orders-v2/orders/{visibleOrder.OrderId}/warehouseman-task/complete",
            content: null);
        Assert.True(
            completeResponse.StatusCode is HttpStatusCode.OK or HttpStatusCode.NoContent,
            $"expected 200 or 204, got {(int)completeResponse.StatusCode}");

        var repeatedCompleteResponse = await warehousemanClient.PostAsync(
            $"/api/orders-v2/orders/{visibleOrder.OrderId}/warehouseman-task/complete",
            content: null);
        Assert.True(
            repeatedCompleteResponse.StatusCode is HttpStatusCode.OK or HttpStatusCode.NoContent,
            $"expected idempotent 200 or 204, got {(int)repeatedCompleteResponse.StatusCode}");

        var listResponse = await warehousemanClient.GetAsync("/api/orders-v2/orders");
        Assert.Equal(HttpStatusCode.OK, listResponse.StatusCode);
        var rows = await listResponse.Content.ReadFromJsonAsync<List<WarehousemanOrdersListProjectionResponse>>();
        Assert.NotNull(rows);
        Assert.Empty(rows);

        var pwaListResponse = await warehousemanClient.GetAsync("/api/pwa/warehouseman/tasks");
        Assert.Equal(HttpStatusCode.OK, pwaListResponse.StatusCode);
        var pwaRows = await pwaListResponse.Content.ReadFromJsonAsync<List<WarehousemanPwaTaskListItemResponse>>();
        Assert.NotNull(pwaRows);
        Assert.Empty(pwaRows);

        var detailResponse = await warehousemanClient.GetAsync($"/api/orders-v2/orders/{visibleOrder.OrderId}");
        Assert.Equal(HttpStatusCode.OK, detailResponse.StatusCode);
        var detailJson = JsonNode.Parse(await detailResponse.Content.ReadAsStringAsync())!.AsObject();
        Assert.Equal("completed", detailJson["warehousemanTask"]?["status"]?.GetValue<string>());
        Assert.Equal(false, detailJson["warehousemanTask"]?["canComplete"]?.GetValue<bool>());
        Assert.Equal(2, detailJson["warehousemanTask"]?["completedObjects"]?.GetValue<int>());
        Assert.Equal(2, detailJson["warehousemanTask"]?["totalObjects"]?.GetValue<int>());
        Assert.All(detailJson["stageData"]?["dataCollection"]?["warehouseDeliveryObjects"]!.AsArray(), item =>
        {
            Assert.Equal("complete", item?["receiptSeriesStatus"]?.GetValue<string>());
        });

        var objectDetailResponse = await warehousemanClient.GetAsync(
            $"/api/orders-v2/orders/{visibleOrder.OrderId}/warehouseman-objects/{objectIds[0]}");
        Assert.Equal(HttpStatusCode.OK, objectDetailResponse.StatusCode);
        var objectDetailJson = JsonNode.Parse(await objectDetailResponse.Content.ReadAsStringAsync())!.AsObject();
        Assert.Equal("completed", objectDetailJson["warehousemanTask"]?["status"]?.GetValue<string>());

        using var replacementContent = new ByteArrayContent([0x89, 0x50, 0x4E, 0x47]);
        replacementContent.Headers.ContentType = new System.Net.Http.Headers.MediaTypeHeaderValue("image/png");
        var replaceAfterComplete = await warehousemanClient.PutAsync(
            $"/api/orders-v2/orders/{visibleOrder.OrderId}/warehouseman-objects/{objectIds[0]}/receipt-slots/front/content",
            replacementContent);
        Assert.Equal(HttpStatusCode.Conflict, replaceAfterComplete.StatusCode);
        var replacePayload = await replaceAfterComplete.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(replacePayload);
        Assert.Equal("WAREHOUSEMAN_TASK_ALREADY_COMPLETED_FOR_EDIT", replacePayload.Code);
    }

    [Fact]
    public async Task Warehouseman_task_complete_returns_conflict_when_any_object_receipt_series_is_incomplete()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var warehouseman = await CreateWarehouseman(specialistClient, "warehouseman_mobile_complete_task_blocked");
        var visibleOrder = await CreateWarehousemanScopedOrder(
            seeded,
            specialistClient,
            coordinatorClient,
            warehouseman.WarehousemanId,
            "Warszawa, ul. Finalna 61",
            "SAP-WAREHOUSEMAN-COMPLETE-02",
            "2026-03-25",
            markReady: true,
            warehouseObjects: ["Regał A"]);

        var objectId = await ReadFirstWarehouseObjectId(visibleOrder.OrderId);
        await SeedForemanDuringShots(visibleOrder.OrderId, objectId, "front", "left", "right", "back");
        var warehousemanToken = await Login(warehouseman.Email, warehouseman.GeneratedPassword);
        using var warehousemanClient = CreateAuthedClient(warehousemanToken);

        await UploadWarehousemanReceiptSlot(
            warehousemanClient,
            visibleOrder.OrderId,
            objectId,
            "front",
            [0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10]);

        var response = await warehousemanClient.PostAsync(
            $"/api/orders-v2/orders/{visibleOrder.OrderId}/warehouseman-task/complete",
            content: null);
        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);

        var payload = await response.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("WAREHOUSEMAN_TASK_NOT_READY", payload.Code);
    }

    private async Task<OrderV2WarehousemanCreateResponse> CreateWarehouseman(HttpClient specialistClient, string emailPrefix)
    {
        var response = await specialistClient.PostAsJsonAsync("/api/orders-v2/warehousemen", new
        {
            firstName = "Jan",
            lastName = "Magazynier",
            phone = "+48 700 555 100",
            email = $"{emailPrefix}_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);

        var warehouseman = await response.Content.ReadFromJsonAsync<OrderV2WarehousemanCreateResponse>();
        Assert.NotNull(warehouseman);
        return warehouseman;
    }

    private async Task<OrderV2StateResponse> CreateWarehousemanScopedOrder(
        SeededOrdersV2Fixture seeded,
        HttpClient specialistClient,
        HttpClient coordinatorClient,
        Guid warehousemanId,
        string location,
        string sapNumber,
        string executionDate,
        bool markReady,
        IReadOnlyList<string>? warehouseObjects = null)
    {
        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location,
            sapNumber,
            executionDate,
        });
        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var submitResponse = await specialistClient.PostAsync(
            $"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData",
            content: null);
        Assert.Equal(HttpStatusCode.OK, submitResponse.StatusCode);

        var technicalUpdate = await specialistClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji",
            new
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
                itemsToWarehouse = "Wyposazenie do magazynu klienta",
                warehousemanId,
                additionalInformation = "Na miejscu bedzie kierownik lokalu",
            });
        Assert.Equal(HttpStatusCode.OK, technicalUpdate.StatusCode);

        if (warehouseObjects is { Count: > 0 })
        {
            var replaceObjectsResponse = await coordinatorClient.PutAsJsonAsync(
                $"/api/orders-v2/orders/{created.OrderId}/warehouse-delivery-objects",
                warehouseObjects.Select(name => new { name }).ToArray());
            Assert.Equal(HttpStatusCode.OK, replaceObjectsResponse.StatusCode);
        }

        if (markReady)
        {
            var markReadyResponse = await specialistClient.PostAsync(
                $"/api/orders-v2/orders/{created.OrderId}/transitions/CompleteTechnicalDataBefore72h",
                content: null);
            Assert.Equal(HttpStatusCode.OK, markReadyResponse.StatusCode);
        }

        return created;
    }

    private sealed record WarehousemanOrdersListProjectionResponse(
        Guid OrderId,
        string OrderNumber,
        string ExecutionDate,
        string Location,
        string BusinessStatus);

    private sealed record WarehousemanPwaTaskListItemResponse(
        Guid OrderId,
        string OrderNumber,
        string ExecutionDate,
        string Location,
        WarehousemanPwaTaskSummaryResponse WarehousemanTask,
        WarehousemanPwaReceiptReadinessResponse WarehouseReceiptReadiness);

    private sealed record WarehousemanPwaTaskSummaryResponse(
        string Status,
        bool CanComplete,
        string? CompletedAt,
        int CompletedObjects,
        int TotalObjects);

    private sealed record WarehousemanPwaReceiptReadinessResponse(
        int ReadyObjects,
        int InProgressObjects,
        int BlockedObjects,
        List<string> Blockers);

    private sealed record WarehousemanPwaTaskDetailsResponse(
        Guid OrderId,
        string OrderNumber,
        string ExecutionDate,
        string Location,
        WarehousemanPwaTaskSummaryResponse WarehousemanTask,
        List<WarehousemanPwaObjectListItemResponse> Objects);

    private sealed record WarehousemanPwaObjectListItemResponse(
        Guid ObjectId,
        string Name,
        string Tag,
        string Status,
        string ReceiptSeriesStatus,
        string WarehouseReceiptGateStatus);

    private sealed record WarehousemanObjectDetailResponse(
        Guid OrderId,
        Guid ObjectId,
        string Name,
        string Tag,
        string Status,
        List<WarehousemanObjectPhotoResponse> ForemanDemolitionPhotos,
        WarehousemanObjectForemanReceiptGateResponse ForemanReceiptGate,
        WarehousemanObjectWarehouseReceiptGateResponse WarehouseReceiptGate,
        WarehousemanObjectReceiptSeriesResponse WarehouseReceiptSeries,
        List<WarehousemanObjectReceiptSlotResponse> WarehouseReceiptSlots);

    private sealed record WarehousemanObjectForemanReceiptGateResponse(
        string Status,
        int RequiredShotsCompleted,
        int RequiredShotsTotal,
        List<string> MissingShotKeys);

    private sealed record WarehousemanObjectWarehouseReceiptGateResponse(
        string Status,
        List<string> Blockers,
        WarehousemanObjectForemanRequiredPhotosGateResponse ForemanRequiredPhotos,
        WarehousemanObjectK3ApprovalGateResponse K3Approval);

    private sealed record WarehousemanObjectForemanRequiredPhotosGateResponse(
        int Completed,
        int Total,
        List<string> MissingShotKeys);

    private sealed record WarehousemanObjectK3ApprovalGateResponse(
        string Status,
        string? ConfirmedAt,
        string? ApprovedByRole);

    private sealed record WarehousemanObjectPhotoResponse(
        string MediaId,
        string? PreviewUrl,
        string? ShotKey,
        string CompletedAt);

    private sealed record WarehousemanObjectReceiptSeriesResponse(
        string Status,
        int CompletedSlots,
        int TotalSlots);

    private sealed record WarehousemanObjectReceiptSlotResponse(
        string SlotKey,
        string? MediaId,
        string? PreviewUrl,
        string Status,
        string? CompletedAt);

    private sealed record UploadedWarehousemanReceiptSlot(
        string MediaId,
        string SlotKey,
        string StoredPath);

    private async Task SetOrderBusinessStatus(Guid orderId, string businessStatus)
    {
        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();

        var order = await db.Set<OrderV2OrderEntity>().SingleAsync(x => x.Id == orderId);
        order.BusinessStatus = businessStatus;
        await db.SaveChangesAsync();
    }

    private async Task<Guid> ReadFirstWarehouseObjectId(Guid orderId)
    {
        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();

        return await db.Set<OrderV2WarehouseDeliveryObjectEntity>()
            .Where(x => x.OrderId == orderId)
            .OrderBy(x => x.Sequence)
            .Select(x => x.Id)
            .FirstAsync();
    }

    private async Task<List<Guid>> ReadWarehouseObjectIds(Guid orderId)
    {
        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();

        return await db.Set<OrderV2WarehouseDeliveryObjectEntity>()
            .Where(x => x.OrderId == orderId)
            .OrderBy(x => x.Sequence)
            .Select(x => x.Id)
            .ToListAsync();
    }

    private async Task SeedForemanDuringShots(Guid orderId, Guid objectId, params string[] shotKeys)
    {
        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
        var occurredAt = DateTimeOffset.UtcNow;

        foreach (var shotKey in shotKeys)
        {
            AddHistoryEntryWithPayloadMetadata(db, new OrderV2HistoryEntryEntity
            {
                Id = Guid.NewGuid(),
                OrderId = orderId,
                OccurredAt = occurredAt,
                EventType = "ForemanMediaCompleted",
                ActorRole = "Brygadzista",
                ActorAccountId = null,
                PayloadJson = System.Text.Json.JsonSerializer.Serialize(new
                {
                    mediaId = $"foreman-{shotKey}-{Guid.NewGuid():N}",
                    context = "during",
                    objectId,
                    shotKey,
                    completedAt = occurredAt.ToString("O"),
                }),
            });
            occurredAt = occurredAt.AddSeconds(1);
        }

        await db.SaveChangesAsync();
    }

    private async Task SeedK3AfterApproval(Guid orderId, string decision)
    {
        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
        var submittedAt = DateTimeOffset.UtcNow.AddSeconds(-1);
        var decidedAt = DateTimeOffset.UtcNow;

        AddHistoryEntryWithPayloadMetadata(db, new OrderV2HistoryEntryEntity
        {
            Id = Guid.NewGuid(),
            OrderId = orderId,
            OccurredAt = submittedAt,
            EventType = "ForemanAfterSubmitted",
            ActorRole = "Brygadzista",
            ActorAccountId = null,
            PayloadJson = System.Text.Json.JsonSerializer.Serialize(new
            {
                submittedBy = "Brygadzista",
                activeClientMediaIds = Array.Empty<string>(),
                snapshotPhotos = Array.Empty<object>(),
                mutationId = $"seed-k3-submit-{Guid.NewGuid():N}",
            }),
        });

        AddHistoryEntryWithPayloadMetadata(db, new OrderV2HistoryEntryEntity
        {
            Id = Guid.NewGuid(),
            OrderId = orderId,
            OccurredAt = decidedAt,
            EventType = "ForemanAfterPartnerDecided",
            ActorRole = "Partner",
            ActorAccountId = null,
            PayloadJson = System.Text.Json.JsonSerializer.Serialize(new
            {
                decision,
                note = decision == "rejected" ? "Wymaga poprawek" : null,
                mutationId = $"seed-k3-decision-{Guid.NewGuid():N}",
            }),
        });

        await db.SaveChangesAsync();
    }

    private static async Task<UploadedWarehousemanReceiptSlot> UploadWarehousemanReceiptSlot(
        HttpClient warehousemanClient,
        Guid orderId,
        Guid objectId,
        string slotKey,
        byte[] bytes)
    {
        using var content = new ByteArrayContent(bytes);
        content.Headers.ContentType = new System.Net.Http.Headers.MediaTypeHeaderValue(
            bytes.Length == 4 ? "image/png" : "image/jpeg");

        var response = await warehousemanClient.PutAsync(
            $"/api/orders-v2/orders/{orderId}/warehouseman-objects/{objectId}/receipt-slots/{slotKey}/content",
            content);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var payload = await response.Content.ReadFromJsonAsync<UploadedWarehousemanReceiptSlot>();
        Assert.NotNull(payload);
        Assert.False(string.IsNullOrWhiteSpace(payload.StoredPath));
        return payload;
    }
}
