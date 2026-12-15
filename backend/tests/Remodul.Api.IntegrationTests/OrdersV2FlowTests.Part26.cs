using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Remodul.Api.Infrastructure.Persistence;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Api.IntegrationTests;

public sealed partial class OrdersV2FlowTests
{
    private static readonly string[] Part26RequiredShotKeys = ["front", "left", "right", "back"];

    [Fact]
    public async Task Part26_Warehouseman_gate_counts_foreman_created_client_warehouse_object_media_by_visible_alias()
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

        var warehouseman = await CreateWarehouseman(specialistClient, "warehouseman_alias_gate");
        var visibleOrder = await CreateWarehousemanScopedOrder(
            seeded,
            specialistClient,
            coordinatorClient,
            warehouseman.WarehousemanId,
            "Warszawa, ul. Aliasowa 10",
            "SAP-WAREHOUSEMAN-ALIAS-01",
            "2026-03-26",
            markReady: true,
            warehouseObjects: ["Obiekt koordynatora"]);

        await AssignSubcontractorCrewAndStartExecution(seeded, coordinatorClient, visibleOrder.OrderId);

        var coordinatorObjectId = await ReadFirstWarehouseObjectId(visibleOrder.OrderId);
        await SeedForemanDuringShots(visibleOrder.OrderId, coordinatorObjectId, Part26RequiredShotKeys);

        var foremanVisibleObjectId = $"foreman-client-{Guid.NewGuid():N}";
        const string foremanObjectName = "Obiekt brygadzisty alias";
        await CreateForemanClientWarehouseObject(
            subcontractorClient,
            visibleOrder.OrderId,
            foremanVisibleObjectId,
            foremanObjectName);
        var foremanWarehouseObjectId = await ReadWarehouseObjectIdByName(visibleOrder.OrderId, foremanObjectName);

        await CompleteForemanDuringShots(subcontractorClient, visibleOrder.OrderId, foremanVisibleObjectId, Part26RequiredShotKeys);

        var warehousemanToken = await Login(warehouseman.Email, warehouseman.GeneratedPassword);
        using var warehousemanClient = CreateAuthedClient(warehousemanToken);

        var taskDetailResponse = await warehousemanClient.GetAsync($"/api/pwa/warehouseman/tasks/{visibleOrder.OrderId}");
        Assert.Equal(HttpStatusCode.OK, taskDetailResponse.StatusCode);
        var taskDetail = await taskDetailResponse.Content.ReadFromJsonAsync<WarehousemanPwaTaskDetailsResponse>();
        Assert.NotNull(taskDetail);
        Assert.Contains(taskDetail.Objects, item => item.ObjectId == coordinatorObjectId && item.WarehouseReceiptGateStatus == "ready");
        Assert.Contains(taskDetail.Objects, item => item.ObjectId == foremanWarehouseObjectId && item.WarehouseReceiptGateStatus == "ready");

        var objectDetail = await ReadWarehousemanObjectDetail(warehousemanClient, visibleOrder.OrderId, foremanWarehouseObjectId);
        Assert.Equal("ready", objectDetail.ForemanReceiptGate.Status);
        Assert.Equal(4, objectDetail.ForemanReceiptGate.RequiredShotsCompleted);
        Assert.Equal(4, objectDetail.ForemanDemolitionPhotos.Count);
        Assert.Equal(Part26RequiredShotKeys.Order(StringComparer.Ordinal).ToArray(), ReadSortedShotKeys(objectDetail.ForemanDemolitionPhotos));
        Assert.Equal("ready", objectDetail.WarehouseReceiptGate.Status);
        Assert.Equal(4, objectDetail.WarehouseReceiptGate.ForemanRequiredPhotos.Completed);
        Assert.Empty(objectDetail.WarehouseReceiptGate.ForemanRequiredPhotos.MissingShotKeys);

        await UploadWarehousemanReceiptSlot(
            warehousemanClient,
            visibleOrder.OrderId,
            foremanWarehouseObjectId,
            "front",
            [0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10]);
    }

    [Fact]
    public async Task Part26_Warehouseman_gate_keeps_foreman_visible_object_aliases_isolated()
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

        var warehouseman = await CreateWarehouseman(specialistClient, "warehouseman_alias_isolation");
        var visibleOrder = await CreateWarehousemanScopedOrder(
            seeded,
            specialistClient,
            coordinatorClient,
            warehouseman.WarehousemanId,
            "Warszawa, ul. Aliasowa 11",
            "SAP-WAREHOUSEMAN-ALIAS-02",
            "2026-03-27",
            markReady: true,
            warehouseObjects: ["Obiekt koordynatora izolacja"]);
        await AssignSubcontractorCrewAndStartExecution(seeded, coordinatorClient, visibleOrder.OrderId);

        var readyVisibleObjectId = $"foreman-ready-{Guid.NewGuid():N}";
        var blockedVisibleObjectId = $"foreman-blocked-{Guid.NewGuid():N}";
        const string readyObjectName = "Obiekt alias gotowy";
        const string blockedObjectName = "Obiekt alias blokowany";

        await CreateForemanClientWarehouseObject(subcontractorClient, visibleOrder.OrderId, readyVisibleObjectId, readyObjectName);
        await CreateForemanClientWarehouseObject(subcontractorClient, visibleOrder.OrderId, blockedVisibleObjectId, blockedObjectName);
        var readyWarehouseObjectId = await ReadWarehouseObjectIdByName(visibleOrder.OrderId, readyObjectName);
        var blockedWarehouseObjectId = await ReadWarehouseObjectIdByName(visibleOrder.OrderId, blockedObjectName);

        await CompleteForemanDuringShots(subcontractorClient, visibleOrder.OrderId, readyVisibleObjectId, Part26RequiredShotKeys);
        await CompleteForemanDuringShots(subcontractorClient, visibleOrder.OrderId, blockedVisibleObjectId, ["front", "left", "right"]);

        var warehousemanToken = await Login(warehouseman.Email, warehouseman.GeneratedPassword);
        using var warehousemanClient = CreateAuthedClient(warehousemanToken);

        var taskDetailResponse = await warehousemanClient.GetAsync($"/api/pwa/warehouseman/tasks/{visibleOrder.OrderId}");
        Assert.Equal(HttpStatusCode.OK, taskDetailResponse.StatusCode);
        var taskDetail = await taskDetailResponse.Content.ReadFromJsonAsync<WarehousemanPwaTaskDetailsResponse>();
        Assert.NotNull(taskDetail);

        Assert.Contains(taskDetail.Objects, item => item.ObjectId == readyWarehouseObjectId && item.WarehouseReceiptGateStatus == "ready");
        Assert.Contains(taskDetail.Objects, item => item.ObjectId == blockedWarehouseObjectId && item.WarehouseReceiptGateStatus == "blocked");

        var listResponse = await warehousemanClient.GetAsync("/api/pwa/warehouseman/tasks");
        Assert.Equal(HttpStatusCode.OK, listResponse.StatusCode);
        var listRows = await listResponse.Content.ReadFromJsonAsync<List<WarehousemanPwaTaskListItemResponse>>();
        Assert.NotNull(listRows);
        var listRow = Assert.Single(listRows);
        Assert.Equal(visibleOrder.OrderId, listRow.OrderId);
        Assert.Equal(1, listRow.WarehouseReceiptReadiness.ReadyObjects);
        Assert.Equal(0, listRow.WarehouseReceiptReadiness.InProgressObjects);
        Assert.Equal(2, listRow.WarehouseReceiptReadiness.BlockedObjects);
        Assert.Contains("foreman_required_photos", listRow.WarehouseReceiptReadiness.Blockers);
        Assert.DoesNotContain("k3_approval", listRow.WarehouseReceiptReadiness.Blockers);

        var blockedObjectDetail = await ReadWarehousemanObjectDetail(warehousemanClient, visibleOrder.OrderId, blockedWarehouseObjectId);
        Assert.Equal("blocked", blockedObjectDetail.WarehouseReceiptGate.Status);
        Assert.Equal(3, blockedObjectDetail.WarehouseReceiptGate.ForemanRequiredPhotos.Completed);
        Assert.Equal(["back"], blockedObjectDetail.WarehouseReceiptGate.ForemanRequiredPhotos.MissingShotKeys);
    }

    [Fact]
    public async Task Part26_Warehouseman_gate_ignores_archived_foreman_visible_alias_media()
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

        var warehouseman = await CreateWarehouseman(specialistClient, "warehouseman_alias_archive");
        var visibleOrder = await CreateWarehousemanScopedOrder(
            seeded,
            specialistClient,
            coordinatorClient,
            warehouseman.WarehousemanId,
            "Warszawa, ul. Aliasowa 12",
            "SAP-WAREHOUSEMAN-ALIAS-03",
            "2026-03-28",
            markReady: true,
            warehouseObjects: ["Obiekt koordynatora archiwum"]);
        await AssignSubcontractorCrewAndStartExecution(seeded, coordinatorClient, visibleOrder.OrderId);

        var foremanVisibleObjectId = $"foreman-archive-{Guid.NewGuid():N}";
        const string foremanObjectName = "Obiekt alias archiwum";
        await CreateForemanClientWarehouseObject(
            subcontractorClient,
            visibleOrder.OrderId,
            foremanVisibleObjectId,
            foremanObjectName);
        var foremanWarehouseObjectId = await ReadWarehouseObjectIdByName(visibleOrder.OrderId, foremanObjectName);

        var completedMedia = await CompleteForemanDuringShots(
            subcontractorClient,
            visibleOrder.OrderId,
            foremanVisibleObjectId,
            Part26RequiredShotKeys);
        await ArchiveForemanMedia(visibleOrder.OrderId, completedMedia.Single(x => x.ShotKey == "back").MediaId);

        var warehousemanToken = await Login(warehouseman.Email, warehouseman.GeneratedPassword);
        using var warehousemanClient = CreateAuthedClient(warehousemanToken);

        var objectDetail = await ReadWarehousemanObjectDetail(warehousemanClient, visibleOrder.OrderId, foremanWarehouseObjectId);
        Assert.Equal("blocked", objectDetail.WarehouseReceiptGate.Status);
        Assert.Equal(3, objectDetail.WarehouseReceiptGate.ForemanRequiredPhotos.Completed);
        Assert.Equal(["back"], objectDetail.WarehouseReceiptGate.ForemanRequiredPhotos.MissingShotKeys);
        Assert.Equal(3, objectDetail.ForemanDemolitionPhotos.Count);
    }

    private async Task AssignSubcontractorCrewAndStartExecution(
        SeededOrdersV2Fixture seeded,
        HttpClient coordinatorClient,
        Guid orderId)
    {
        var foremanWorkerId = await ReadWorkerIdByEmail(seeded.WorkerLogin);
        var assignCrew = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/stages/ZbieranieInformacji",
            new
            {
                estimatedAmount = "2400",
                foremanWorkerId,
                workerIds = new[] { foremanWorkerId },
                subcontractorId = string.Empty,
            });
        Assert.Equal(HttpStatusCode.OK, assignCrew.StatusCode);

        var startExecution = await coordinatorClient.PostAsync(
            $"/api/orders-v2/orders/{orderId}/transitions/StartExecution",
            content: null);
        Assert.Equal(HttpStatusCode.OK, startExecution.StatusCode);

        var assignSubcontractor = await coordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/subcontractor-assignment",
            new
            {
                subcontractorId = seeded.SubcontractorId,
            });
        Assert.Equal(HttpStatusCode.OK, assignSubcontractor.StatusCode);
    }

    private static async Task CreateForemanClientWarehouseObject(
        HttpClient subcontractorClient,
        Guid orderId,
        string visibleObjectId,
        string name)
    {
        var createObject = await subcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/foreman-workflow/during/objects",
            new
            {
                objectId = visibleObjectId,
                name,
                isClientWarehouse = true,
                mutationId = $"mut-object-{Guid.NewGuid():N}",
            });
        Assert.Equal(HttpStatusCode.OK, createObject.StatusCode);
    }

    private static async Task<List<UploadedForemanMedia>> CompleteForemanDuringShots(
        HttpClient subcontractorClient,
        Guid orderId,
        string visibleObjectId,
        IReadOnlyList<string> shotKeys)
    {
        var completedMedia = new List<UploadedForemanMedia>(shotKeys.Count);
        foreach (var shotKey in shotKeys)
        {
            var media = await UploadCompletedForemanMedia(
                subcontractorClient,
                orderId,
                "during",
                $"foreman-{shotKey}-{Guid.NewGuid():N}",
                visibleObjectId,
                shotKey);

            var shotSubmit = await subcontractorClient.PutAsJsonAsync(
                $"/api/orders-v2/orders/{orderId}/foreman-workflow/during/objects/{visibleObjectId}/shots/{shotKey}",
                new
                {
                    clientPhotoId = media.ClientMediaId,
                    mediaId = media.MediaId,
                    mutationId = $"mut-shot-{shotKey}-{Guid.NewGuid():N}",
                });
            Assert.Equal(HttpStatusCode.OK, shotSubmit.StatusCode);
            completedMedia.Add(media);
        }

        return completedMedia;
    }

    private async Task<Guid> ReadWarehouseObjectIdByName(Guid orderId, string name)
    {
        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();

        return await db.Set<OrderV2WarehouseDeliveryObjectEntity>()
            .Where(x => x.OrderId == orderId && x.Name == name)
            .Select(x => x.Id)
            .SingleAsync();
    }

    private async Task ArchiveForemanMedia(Guid orderId, string mediaId)
    {
        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
        var occurredAt = DateTimeOffset.UtcNow;

        AddHistoryEntryWithPayloadMetadata(db, new OrderV2HistoryEntryEntity
        {
            Id = Guid.NewGuid(),
            OrderId = orderId,
            OccurredAt = occurredAt,
            EventType = "ForemanMediaArchived",
            ActorRole = "Brygadzista",
            ActorAccountId = null,
            PayloadJson = JsonSerializer.Serialize(new
            {
                mediaId,
                mutationId = $"mut-archive-{Guid.NewGuid():N}",
                archivedAt = occurredAt.ToString("O"),
            }),
        });

        await db.SaveChangesAsync();
    }

    private static async Task<WarehousemanObjectDetailResponse> ReadWarehousemanObjectDetail(
        HttpClient warehousemanClient,
        Guid orderId,
        Guid objectId)
    {
        var objectDetailResponse = await warehousemanClient.GetAsync(
            $"/api/orders-v2/orders/{orderId}/warehouseman-objects/{objectId}");
        Assert.Equal(HttpStatusCode.OK, objectDetailResponse.StatusCode);

        var objectDetail = await objectDetailResponse.Content.ReadFromJsonAsync<WarehousemanObjectDetailResponse>();
        Assert.NotNull(objectDetail);
        return objectDetail;
    }

    private static string[] ReadSortedShotKeys(List<WarehousemanObjectPhotoResponse> photos)
        => photos
            .Select(x => x.ShotKey)
            .Where(x => !string.IsNullOrWhiteSpace(x))
            .Select(x => x!)
            .Order(StringComparer.Ordinal)
            .ToArray();
}
