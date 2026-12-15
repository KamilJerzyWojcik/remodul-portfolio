using System.Net;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Remodul.Api.Infrastructure.Persistence;
using Remodul.Orders.Infrastructure.OrdersV2;
using Remodul.Orders.Infrastructure.Persistence;

namespace Remodul.Api.IntegrationTests;

public sealed partial class OrdersV2FlowTests
{
    private static readonly DuringPhotoRefPayload MissingDuringPhoto = new(null, null);

    [Fact]
    public async Task Foreman_can_mark_during_object_missing_on_store_and_complete_without_required_shots()
    {
        using var context = await PrepareClientWarehouseDuringContext();
        await UnlockDuringForCroContext(context);
        var objectId = $"missing-object-{Guid.NewGuid():N}";

        var upsertMissing = await UpsertMissingOnStoreObject(
            context.SubcontractorClient,
            context.OrderId,
            objectId,
            "Agregat planowany",
            isClientWarehouse: false,
            isMissingOnStore: true);
        Assert.Equal(HttpStatusCode.OK, upsertMissing.StatusCode);

        var workflow = await context.SubcontractorClient.GetFromJsonAsync<OrderV2ForemanWorkflowResponse>(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow");
        Assert.NotNull(workflow);
        var missingObject = Assert.Single(workflow.DuringObjects!, item => item.ObjectId == objectId);
        Assert.True(missingObject.IsMissingOnStore);

        var completeDuring = await context.SubcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow/during/complete",
            CreateDuringCompleteRequest(
                [
                    new DuringObjectSnapshotPayload(
                        objectId,
                        MissingDuringPhoto,
                        MissingDuringPhoto,
                        MissingDuringPhoto,
                        MissingDuringPhoto,
                        IsMissingOnStore: true)
                ],
                new
                {
                    mode = "deferred_to_coordinator",
                    quantityKg = (string?)null,
                },
                mutationId: $"mut-during-complete-missing-{Guid.NewGuid():N}"));
        Assert.Equal(HttpStatusCode.OK, completeDuring.StatusCode);

        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
        var sourceBuilder = scope.ServiceProvider.GetRequiredService<OrdersWorkDocumentationPdfSourceBuilder>();
        var order = await db.Set<OrderV2OrderEntity>().SingleAsync(x => x.Id == context.OrderId);

        var document = await sourceBuilder.Build(order, isDraft: true, CancellationToken.None);
        var workDocumentationObject = Assert.Single(document.DuringObjects, item => item.ObjectId == objectId);
        Assert.Equal("Obiektu nie ma na sklepie", workDocumentationObject.Subtitle);
        Assert.Empty(workDocumentationObject.Shots);
        Assert.Empty(workDocumentationObject.ExtraPhotos);
    }

    [Fact]
    public async Task Foreman_unchecking_missing_on_store_restores_required_shot_validation()
    {
        using var context = await PrepareClientWarehouseDuringContext();
        await UnlockDuringForCroContext(context);
        var objectId = $"missing-restore-{Guid.NewGuid():N}";

        var markMissing = await UpsertMissingOnStoreObject(
            context.SubcontractorClient,
            context.OrderId,
            objectId,
            "Szafa RACK",
            isClientWarehouse: false,
            isMissingOnStore: true);
        Assert.Equal(HttpStatusCode.OK, markMissing.StatusCode);

        var uncheckMissing = await UpsertMissingOnStoreObject(
            context.SubcontractorClient,
            context.OrderId,
            objectId,
            "Szafa RACK",
            isClientWarehouse: false,
            isMissingOnStore: false);
        Assert.Equal(HttpStatusCode.OK, uncheckMissing.StatusCode);

        var completeDuring = await context.SubcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow/during/complete",
            CreateDuringCompleteRequest(
                [
                    new DuringObjectSnapshotPayload(
                        objectId,
                        MissingDuringPhoto,
                        MissingDuringPhoto,
                        MissingDuringPhoto,
                        MissingDuringPhoto,
                        IsMissingOnStore: false)
                ],
                new
                {
                    mode = "deferred_to_coordinator",
                    quantityKg = (string?)null,
                },
                mutationId: $"mut-during-complete-unchecked-{Guid.NewGuid():N}"));
        Assert.Equal(HttpStatusCode.Conflict, completeDuring.StatusCode);

        var payload = await completeDuring.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("FOREMAN_DURING_REQUIRED_SHOT_MISSING", payload.Code);
    }

    [Fact]
    public async Task Warehouseman_pwa_ignores_missing_on_store_objects_and_hides_empty_all_missing_task()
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

        var warehouseman = await CreateWarehouseman(specialistClient, "warehouseman_missing_mixed");
        var warehousemanSession = await LoginSession(warehouseman.Email, warehouseman.GeneratedPassword);
        using var warehousemanClient = warehousemanSession.Client;

        var mixedOrder = await CreateWarehousemanScopedOrder(
            seeded,
            specialistClient,
            coordinatorClient,
            warehouseman.WarehousemanId,
            "Poznan, ul. Magazynowa 1",
            "SAP-WH-MISS-MIX",
            "2026-03-24",
            markReady: true,
            warehouseObjects: ["Agregat A", "Agregat B"]);
        await AssignSubcontractorAndStartExecution(seeded, coordinatorClient, subcontractorClient, mixedOrder.OrderId);
        var mixedObjectIds = await ReadWarehouseObjectIds(mixedOrder.OrderId);

        var markFirstMissing = await UpsertMissingOnStoreObject(
            subcontractorClient,
            mixedOrder.OrderId,
            mixedObjectIds[0].ToString(),
            "Agregat A",
            isClientWarehouse: true,
            isMissingOnStore: true);
        Assert.Equal(HttpStatusCode.OK, markFirstMissing.StatusCode);

        var missingObjectDetailResponse = await warehousemanClient.GetAsync(
            $"/api/orders-v2/orders/{mixedOrder.OrderId}/warehouseman-objects/{mixedObjectIds[0]}");
        Assert.Equal(HttpStatusCode.NotFound, missingObjectDetailResponse.StatusCode);
        var missingObjectDetailPayload = await missingObjectDetailResponse.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(missingObjectDetailPayload);
        Assert.Equal("ORDER_WAREHOUSE_OBJECT_NOT_FOUND", missingObjectDetailPayload.Code);

        var mixedDetails = await warehousemanClient.GetFromJsonAsync<WarehousemanPwaTaskDetailsResponse>(
            $"/api/pwa/warehouseman/tasks/{mixedOrder.OrderId}");
        Assert.NotNull(mixedDetails);
        var activeObject = Assert.Single(mixedDetails.Objects);
        Assert.Equal(mixedObjectIds[1], activeObject.ObjectId);
        Assert.Equal(1, mixedDetails.WarehousemanTask.TotalObjects);

        var allMissingOrder = await CreateWarehousemanScopedOrder(
            seeded,
            specialistClient,
            coordinatorClient,
            warehouseman.WarehousemanId,
            "Poznan, ul. Magazynowa 2",
            "SAP-WH-MISS-ALL",
            "2026-03-25",
            markReady: true,
            warehouseObjects: ["Agregat C"]);
        await AssignSubcontractorAndStartExecution(seeded, coordinatorClient, subcontractorClient, allMissingOrder.OrderId);
        var allMissingObjectId = await ReadFirstWarehouseObjectId(allMissingOrder.OrderId);

        var markAllMissing = await UpsertMissingOnStoreObject(
            subcontractorClient,
            allMissingOrder.OrderId,
            allMissingObjectId.ToString(),
            "Agregat C",
            isClientWarehouse: true,
            isMissingOnStore: true);
        Assert.Equal(HttpStatusCode.OK, markAllMissing.StatusCode);

        var taskList = await warehousemanClient.GetFromJsonAsync<List<WarehousemanPwaTaskListItemResponse>>("/api/pwa/warehouseman/tasks");
        Assert.NotNull(taskList);
        Assert.Contains(taskList, item => item.OrderId == mixedOrder.OrderId);
        Assert.DoesNotContain(taskList, item => item.OrderId == allMissingOrder.OrderId);

        var allMissingDetails = await warehousemanClient.GetFromJsonAsync<WarehousemanPwaTaskDetailsResponse>(
            $"/api/pwa/warehouseman/tasks/{allMissingOrder.OrderId}");
        Assert.NotNull(allMissingDetails);
        Assert.Equal("not_required", allMissingDetails.WarehousemanTask.Status);
        Assert.Empty(allMissingDetails.Objects);
    }

    private static Task<HttpResponseMessage> UpsertMissingOnStoreObject(
        HttpClient foremanClient,
        Guid orderId,
        string objectId,
        string name,
        bool isClientWarehouse,
        bool isMissingOnStore)
        => foremanClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/foreman-workflow/during/objects",
            new
            {
                objectId,
                name,
                isClientWarehouse,
                isMissingOnStore,
                mutationId = $"mut-during-object-missing-{Guid.NewGuid():N}",
            });

    private async Task AssignSubcontractorAndStartExecution(
        SeededOrdersV2Fixture seeded,
        HttpClient coordinatorClient,
        HttpClient subcontractorClient,
        Guid orderId)
    {
        var workerResponse = await coordinatorClient.PostAsJsonAsync("/api/orders-v2/workers", new
        {
            firstName = "Jan",
            lastName = "Monter",
            phone = "+48 700 331 562",
            email = $"foreman_missing_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, workerResponse.StatusCode);
        var worker = await workerResponse.Content.ReadFromJsonAsync<OrderV2WorkerCreateResponse>();
        Assert.NotNull(worker);

        var updateCoordinatorDataCollection = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/stages/ZbieranieInformacji",
            new
            {
                estimatedAmount = "2450",
                foremanWorkerId = worker.WorkerId,
                workerIds = new[] { worker.WorkerId },
            });
        Assert.Equal(HttpStatusCode.OK, updateCoordinatorDataCollection.StatusCode);

        var assign = await coordinatorClient.PostAsJsonAsync($"/api/orders-v2/orders/{orderId}/subcontractor-assignment", new
        {
            subcontractorId = seeded.SubcontractorId,
        });
        Assert.Equal(HttpStatusCode.OK, assign.StatusCode);

        var ownWorker = await subcontractorClient.PostAsJsonAsync("/api/orders-v2/subcontractor/workers", new
        {
            firstName = "Pod",
            lastName = "Monter",
            phone = "+48 700 377 562",
            email = $"sub_missing_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, ownWorker.StatusCode);
        var ownWorkerPayload = await ownWorker.Content.ReadFromJsonAsync<OrderV2WorkerResponse>();
        Assert.NotNull(ownWorkerPayload);

        var completeCrew = await subcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/subcontractor-assignment/complete",
            new
            {
                foremanWorkerId = ownWorkerPayload.WorkerId,
                workerIds = new[] { ownWorkerPayload.WorkerId },
            });
        Assert.Equal(HttpStatusCode.OK, completeCrew.StatusCode);

        var startExecution = await coordinatorClient.PostAsync(
            $"/api/orders-v2/orders/{orderId}/transitions/StartExecution",
            content: null);
        Assert.Equal(HttpStatusCode.OK, startExecution.StatusCode);
    }
}
