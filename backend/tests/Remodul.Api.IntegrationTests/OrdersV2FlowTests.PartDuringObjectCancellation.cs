using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Remodul.Api.Infrastructure.Persistence;
using Remodul.Orders.Infrastructure.OrdersV2;
using Remodul.Orders.Infrastructure.Persistence;

namespace Remodul.Api.IntegrationTests;

public sealed partial class OrdersV2FlowTests
{
    [Fact]
    public async Task Foreman_can_cancel_during_object_with_reason_delete_media_and_complete_without_photos()
    {
        using var context = await PrepareClientWarehouseDuringContext();
        await UnlockDuringForCroContext(context);
        var objectId = $"cancelled-object-{Guid.NewGuid():N}";
        const string reason = "Klient nie udostepnil tego obiektu do demontazu.";

        var upsert = await UpsertDuringObject(context.SubcontractorClient, context.OrderId, objectId, "Agregat dachowy");
        Assert.Equal(HttpStatusCode.OK, upsert.StatusCode);

        var front = await UploadCompletedForemanMedia(
            context.SubcontractorClient,
            context.OrderId,
            context: "during",
            clientMediaId: $"cancel-front-{Guid.NewGuid():N}",
            objectId,
            shotKey: "front");
        var extra = await UploadCompletedForemanMedia(
            context.SubcontractorClient,
            context.OrderId,
            context: "during",
            clientMediaId: $"cancel-extra-{Guid.NewGuid():N}",
            objectId);

        var linkFront = await context.SubcontractorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow/during/objects/{objectId}/shots/front",
            new
            {
                clientPhotoId = front.ClientMediaId,
                mediaId = front.MediaId,
                mutationId = $"mut-cancel-link-front-{Guid.NewGuid():N}",
            });
        Assert.Equal(HttpStatusCode.OK, linkFront.StatusCode);

        var previewBeforeCancel = await context.SubcontractorClient.GetAsync(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-media/{front.MediaId}/preview");
        Assert.Equal(HttpStatusCode.OK, previewBeforeCancel.StatusCode);

        var cancel = await CancelDuringObject(context.SubcontractorClient, context.OrderId, objectId, reason);
        Assert.Equal(HttpStatusCode.OK, cancel.StatusCode);

        var workflow = await context.SubcontractorClient.GetFromJsonAsync<OrderV2ForemanWorkflowResponse>(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow");
        Assert.NotNull(workflow);
        var cancelledObject = Assert.Single(workflow.DuringObjects!, item => item.ObjectId == objectId);
        Assert.Equal("cancelled_with_reason", cancelledObject.CompletionMode);
        Assert.Equal(reason, cancelledObject.CancellationReason);
        Assert.NotNull(cancelledObject.CancelledAt);
        Assert.NotNull(cancelledObject.CancelledByRole);
        Assert.Null(cancelledObject.Shots.Front.MediaId);
        Assert.Empty(cancelledObject.ExtraPhotos ?? []);

        var previewAfterCancel = await context.SubcontractorClient.GetAsync(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-media/{front.MediaId}/preview");
        Assert.Equal(HttpStatusCode.NotFound, previewAfterCancel.StatusCode);
        var extraPreviewAfterCancel = await context.SubcontractorClient.GetAsync(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-media/{extra.MediaId}/preview");
        Assert.Equal(HttpStatusCode.NotFound, extraPreviewAfterCancel.StatusCode);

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
                        CompletionMode: "cancelled_with_reason",
                        CancellationReason: reason)
                ],
                new
                {
                    mode = "deferred_to_coordinator",
                    quantityKg = (string?)null,
                },
                mutationId: $"mut-during-complete-cancelled-{Guid.NewGuid():N}"));
        Assert.Equal(HttpStatusCode.OK, completeDuring.StatusCode);

        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
        var sourceBuilder = scope.ServiceProvider.GetRequiredService<OrdersWorkDocumentationPdfSourceBuilder>();
        var order = await db.Set<OrderV2OrderEntity>().SingleAsync(x => x.Id == context.OrderId);
        var document = await sourceBuilder.Build(order, isDraft: true, CancellationToken.None);

        var workDocumentationObject = Assert.Single(document.DuringObjects, item => item.ObjectId == objectId);
        Assert.Contains("Zaliczone bez zdjec", workDocumentationObject.Subtitle);
        Assert.Contains(reason, workDocumentationObject.Subtitle);
        Assert.Empty(workDocumentationObject.Shots);
        Assert.Empty(workDocumentationObject.ExtraPhotos);
    }

    [Fact]
    public async Task Foreman_restore_cancelled_during_object_requires_photos_again()
    {
        using var context = await PrepareClientWarehouseDuringContext();
        await UnlockDuringForCroContext(context);
        var objectId = $"cancel-restore-{Guid.NewGuid():N}";
        const string reason = "Klient zdecydowal, ze obiekt zostaje na miejscu.";

        var upsert = await UpsertDuringObject(context.SubcontractorClient, context.OrderId, objectId, "Lodowka ekspozycyjna");
        Assert.Equal(HttpStatusCode.OK, upsert.StatusCode);
        var cancel = await CancelDuringObject(context.SubcontractorClient, context.OrderId, objectId, reason);
        Assert.Equal(HttpStatusCode.OK, cancel.StatusCode);

        var restore = await RestoreDuringObject(context.SubcontractorClient, context.OrderId, objectId);
        Assert.Equal(HttpStatusCode.OK, restore.StatusCode);

        var workflow = await context.SubcontractorClient.GetFromJsonAsync<OrderV2ForemanWorkflowResponse>(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow");
        Assert.NotNull(workflow);
        var restoredObject = Assert.Single(workflow.DuringObjects!, item => item.ObjectId == objectId);
        Assert.Equal("photos", restoredObject.CompletionMode);
        Assert.Null(restoredObject.CancellationReason);

        var completeDuring = await context.SubcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow/during/complete",
            CreateDuringCompleteRequest(
                [
                    new DuringObjectSnapshotPayload(
                        objectId,
                        MissingDuringPhoto,
                        MissingDuringPhoto,
                        MissingDuringPhoto,
                        MissingDuringPhoto)
                ],
                new
                {
                    mode = "deferred_to_coordinator",
                    quantityKg = (string?)null,
                },
                mutationId: $"mut-during-complete-restored-{Guid.NewGuid():N}"));
        Assert.Equal(HttpStatusCode.Conflict, completeDuring.StatusCode);

        var payload = await completeDuring.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("FOREMAN_DURING_REQUIRED_SHOT_MISSING", payload.Code);
    }

    [Fact]
    public async Task Warehouseman_pwa_ignores_cancelled_during_objects_hides_empty_all_cancelled_task_and_restores_after_restore()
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

        var warehouseman = await CreateWarehouseman(specialistClient, "warehouseman_cancelled_mixed");
        var warehousemanSession = await LoginSession(warehouseman.Email, warehouseman.GeneratedPassword);
        using var warehousemanClient = warehousemanSession.Client;

        var mixedOrder = await CreateWarehousemanScopedOrder(
            seeded,
            specialistClient,
            coordinatorClient,
            warehouseman.WarehousemanId,
            "Poznan, ul. Cancelled 1",
            "SAP-WH-CANCEL-MIX",
            "2026-03-26",
            markReady: true,
            warehouseObjects: ["Agregat anulowany", "Agregat aktywny"]);
        await AssignSubcontractorAndStartExecution(seeded, coordinatorClient, subcontractorClient, mixedOrder.OrderId);
        var mixedObjectIds = await ReadWarehouseObjectIds(mixedOrder.OrderId);

        var cancelFirst = await CancelDuringObject(
            subcontractorClient,
            mixedOrder.OrderId,
            mixedObjectIds[0].ToString(),
            "Nie mozna zdemontowac obiektu.");
        Assert.Equal(HttpStatusCode.OK, cancelFirst.StatusCode);

        var cancelledObjectDetailResponse = await warehousemanClient.GetAsync(
            $"/api/orders-v2/orders/{mixedOrder.OrderId}/warehouseman-objects/{mixedObjectIds[0]}");
        Assert.Equal(HttpStatusCode.NotFound, cancelledObjectDetailResponse.StatusCode);
        var cancelledObjectDetailPayload = await cancelledObjectDetailResponse.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(cancelledObjectDetailPayload);
        Assert.Equal("ORDER_WAREHOUSE_OBJECT_NOT_FOUND", cancelledObjectDetailPayload.Code);

        var mixedDetails = await warehousemanClient.GetFromJsonAsync<WarehousemanPwaTaskDetailsResponse>(
            $"/api/pwa/warehouseman/tasks/{mixedOrder.OrderId}");
        Assert.NotNull(mixedDetails);
        var activeObject = Assert.Single(mixedDetails.Objects);
        Assert.Equal(mixedObjectIds[1], activeObject.ObjectId);
        Assert.Equal(1, mixedDetails.WarehousemanTask.TotalObjects);

        var restoreFirst = await RestoreDuringObject(subcontractorClient, mixedOrder.OrderId, mixedObjectIds[0].ToString());
        Assert.Equal(HttpStatusCode.OK, restoreFirst.StatusCode);

        var restoredDetails = await warehousemanClient.GetFromJsonAsync<WarehousemanPwaTaskDetailsResponse>(
            $"/api/pwa/warehouseman/tasks/{mixedOrder.OrderId}");
        Assert.NotNull(restoredDetails);
        Assert.Equal(2, restoredDetails.WarehousemanTask.TotalObjects);
        Assert.Contains(
            restoredDetails.Objects,
            item => item.ObjectId == mixedObjectIds[0] && item.WarehouseReceiptGateStatus == "blocked");

        var allCancelledOrder = await CreateWarehousemanScopedOrder(
            seeded,
            specialistClient,
            coordinatorClient,
            warehouseman.WarehousemanId,
            "Poznan, ul. Cancelled 2",
            "SAP-WH-CANCEL-ALL",
            "2026-03-27",
            markReady: true,
            warehouseObjects: ["Agregat caly anulowany"]);
        await AssignSubcontractorAndStartExecution(seeded, coordinatorClient, subcontractorClient, allCancelledOrder.OrderId);
        var allCancelledObjectId = await ReadFirstWarehouseObjectId(allCancelledOrder.OrderId);

        var cancelAll = await CancelDuringObject(
            subcontractorClient,
            allCancelledOrder.OrderId,
            allCancelledObjectId.ToString(),
            "Nie ma mozliwosci demontazu.");
        Assert.Equal(HttpStatusCode.OK, cancelAll.StatusCode);

        var taskList = await warehousemanClient.GetFromJsonAsync<List<WarehousemanPwaTaskListItemResponse>>("/api/pwa/warehouseman/tasks");
        Assert.NotNull(taskList);
        Assert.Contains(taskList, item => item.OrderId == mixedOrder.OrderId);
        Assert.DoesNotContain(taskList, item => item.OrderId == allCancelledOrder.OrderId);

        var allCancelledDetails = await warehousemanClient.GetFromJsonAsync<WarehousemanPwaTaskDetailsResponse>(
            $"/api/pwa/warehouseman/tasks/{allCancelledOrder.OrderId}");
        Assert.NotNull(allCancelledDetails);
        Assert.Equal("not_required", allCancelledDetails.WarehousemanTask.Status);
        Assert.Empty(allCancelledDetails.Objects);
    }

    [Fact]
    public async Task Warehouseman_receipt_upload_to_cancelled_during_object_is_not_required()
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

        var warehouseman = await CreateWarehouseman(specialistClient, "warehouseman_cancelled_upload");
        var warehousemanSession = await LoginSession(warehouseman.Email, warehouseman.GeneratedPassword);
        using var warehousemanClient = warehousemanSession.Client;

        var order = await CreateWarehousemanScopedOrder(
            seeded,
            specialistClient,
            coordinatorClient,
            warehouseman.WarehousemanId,
            "Poznan, ul. Cancelled Upload",
            "SAP-WH-CANCEL-UPLOAD",
            "2026-03-28",
            markReady: true,
            warehouseObjects: ["Agregat anulowany"]);
        await AssignSubcontractorAndStartExecution(seeded, coordinatorClient, subcontractorClient, order.OrderId);
        var objectId = await ReadFirstWarehouseObjectId(order.OrderId);

        var cancel = await CancelDuringObject(
            subcontractorClient,
            order.OrderId,
            objectId.ToString(),
            "Nie mozna wykonac demontazu.");
        Assert.Equal(HttpStatusCode.OK, cancel.StatusCode);

        using var content = new ByteArrayContent([0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10]);
        content.Headers.ContentType = new MediaTypeHeaderValue("image/jpeg");
        var upload = await warehousemanClient.PutAsync(
            $"/api/orders-v2/orders/{order.OrderId}/warehouseman-objects/{objectId}/receipt-slots/front/content",
            content);

        Assert.Equal(HttpStatusCode.Conflict, upload.StatusCode);
        var payload = await upload.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("WAREHOUSEMAN_RECEIPT_NOT_REQUIRED_FOR_CANCELLED_OBJECT", payload.Code);
    }

    [Fact]
    public async Task Foreman_cancel_during_object_denies_non_foreman_and_outside_tenant()
    {
        using var context = await PrepareClientWarehouseDuringContext();
        await UnlockDuringForCroContext(context);
        var objectId = $"cancel-denied-{Guid.NewGuid():N}";
        const string reason = "Powod nie powinien zostac zapisany.";

        var upsert = await UpsertDuringObject(context.SubcontractorClient, context.OrderId, objectId, "Regal zamykany");
        Assert.Equal(HttpStatusCode.OK, upsert.StatusCode);

        var coordinatorCancel = await CancelDuringObject(context.CoordinatorClient, context.OrderId, objectId, reason);
        Assert.Equal(HttpStatusCode.Forbidden, coordinatorCancel.StatusCode);

        Assert.NotNull(context.OutsiderSubcontractorClient);
        var outsiderCancel = await CancelDuringObject(context.OutsiderSubcontractorClient!, context.OrderId, objectId, reason);
        Assert.Equal(HttpStatusCode.Forbidden, outsiderCancel.StatusCode);

        var workflow = await context.SubcontractorClient.GetFromJsonAsync<OrderV2ForemanWorkflowResponse>(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow");
        Assert.NotNull(workflow);
        var notCancelledObject = Assert.Single(workflow.DuringObjects!, item => item.ObjectId == objectId);
        Assert.Equal("photos", notCancelledObject.CompletionMode);
        Assert.Null(notCancelledObject.CancellationReason);
    }

    [Fact]
    public async Task Foreman_cancel_and_restore_during_object_are_rejected_after_during_step_submission()
    {
        using var context = await PrepareClientWarehouseDuringContext();
        await UnlockDuringForCroContext(context);
        var objectId = $"cancel-locked-{Guid.NewGuid():N}";
        const string reason = "Klient nie pozwolil wykonac demontazu.";

        var upsert = await UpsertDuringObject(context.SubcontractorClient, context.OrderId, objectId, "Wyspa kasowa");
        Assert.Equal(HttpStatusCode.OK, upsert.StatusCode);
        var cancel = await CancelDuringObject(context.SubcontractorClient, context.OrderId, objectId, reason);
        Assert.Equal(HttpStatusCode.OK, cancel.StatusCode);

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
                        CompletionMode: "cancelled_with_reason",
                        CancellationReason: reason)
                ],
                new
                {
                    mode = "deferred_to_coordinator",
                    quantityKg = (string?)null,
                },
                mutationId: $"mut-during-complete-lock-{Guid.NewGuid():N}"));
        Assert.Equal(HttpStatusCode.OK, completeDuring.StatusCode);

        var cancelAfterClose = await CancelDuringObject(
            context.SubcontractorClient,
            context.OrderId,
            objectId,
            "Powod po wyslaniu kroku nie moze zostac zapisany.");
        Assert.Equal(HttpStatusCode.Conflict, cancelAfterClose.StatusCode);
        var cancelPayload = await cancelAfterClose.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(cancelPayload);
        Assert.Equal("VALIDATION_TRANSITION_NOT_ALLOWED", cancelPayload.Code);

        var restoreAfterClose = await RestoreDuringObject(context.SubcontractorClient, context.OrderId, objectId);
        Assert.Equal(HttpStatusCode.Conflict, restoreAfterClose.StatusCode);
        var restorePayload = await restoreAfterClose.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(restorePayload);
        Assert.Equal("VALIDATION_TRANSITION_NOT_ALLOWED", restorePayload.Code);
    }

    [Theory]
    [InlineData("")]
    [InlineData("za malo")]
    public async Task Foreman_cancel_during_object_validates_reason(string reason)
    {
        using var context = await PrepareClientWarehouseDuringContext();
        await UnlockDuringForCroContext(context);
        var objectId = $"cancel-validation-{Guid.NewGuid():N}";

        var upsert = await UpsertDuringObject(context.SubcontractorClient, context.OrderId, objectId, "Regal sklepowy");
        Assert.Equal(HttpStatusCode.OK, upsert.StatusCode);

        var cancel = await CancelDuringObject(context.SubcontractorClient, context.OrderId, objectId, reason);
        Assert.Equal(HttpStatusCode.BadRequest, cancel.StatusCode);
    }

    [Fact]
    public async Task Foreman_cancel_during_object_validates_too_long_and_html_reason()
    {
        using var context = await PrepareClientWarehouseDuringContext();
        await UnlockDuringForCroContext(context);
        var objectId = $"cancel-validation-{Guid.NewGuid():N}";

        var upsert = await UpsertDuringObject(context.SubcontractorClient, context.OrderId, objectId, "Regal sklepowy");
        Assert.Equal(HttpStatusCode.OK, upsert.StatusCode);

        foreach (var reason in new[] { new string('x', 501), "Powod zawiera <b>HTML</b> i ma byc odrzucony." })
        {
            var cancel = await CancelDuringObject(context.SubcontractorClient, context.OrderId, objectId, reason);
            Assert.Equal(HttpStatusCode.BadRequest, cancel.StatusCode);
        }
    }

    private static Task<HttpResponseMessage> UpsertDuringObject(
        HttpClient foremanClient,
        Guid orderId,
        string objectId,
        string name)
        => foremanClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/foreman-workflow/during/objects",
            new
            {
                objectId,
                name,
                mutationId = $"mut-during-object-{Guid.NewGuid():N}",
            });

    private static Task<HttpResponseMessage> CancelDuringObject(
        HttpClient foremanClient,
        Guid orderId,
        string objectId,
        string reason)
        => foremanClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/foreman-workflow/during/objects/{objectId}/cancel",
            new
            {
                reason,
                mutationId = $"mut-during-object-cancel-{Guid.NewGuid():N}",
            });

    private static Task<HttpResponseMessage> RestoreDuringObject(
        HttpClient foremanClient,
        Guid orderId,
        string objectId)
        => foremanClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/foreman-workflow/during/objects/{objectId}/restore",
            new
            {
                mutationId = $"mut-during-object-restore-{Guid.NewGuid():N}",
            });
}
