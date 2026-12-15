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
    public async Task Subcontractor_mobile_sync_batch_accepts_during_cro_photo_capture_context()
    {
        using var context = await PrepareMobileSyncBatchContext();

        var mutationId = "mut-photo-cro-1";
        var response = await context.SubcontractorClient.PostAsJsonAsync(
            "/api/orders-v2/mobile-sync/batch",
            new
            {
                mutations = new[]
                {
                    new
                    {
                        mutationId,
                        orderId = context.OrderId,
                        type = "photo",
                        deviceId = "device-001",
                        createdAt = "2026-03-24T10:09:00.000Z",
                        payload = new
                        {
                            operation = "photo_capture",
                            syncRefId = "sync-cro-photo-1",
                            context = "during_cro",
                            croGasShotKey = "nameplate",
                        },
                        baseVersion = (long?)null,
                    },
                },
            });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<OrdersV2MobileSyncBatchResponse>();
        Assert.NotNull(payload);
        var result = Assert.Single(payload.Results);
        Assert.Equal(mutationId, result.MutationId);
        Assert.Equal("applied", result.Status);
        Assert.NotNull(result.ServerVersion);
        Assert.Null(result.ErrorCode);

        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
        var history = await db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == context.OrderId && x.EventType == "ForemanMobileSyncMutationApplied")
            .ToListAsync();

        Assert.Contains(
            history,
            entry => entry.PayloadJson is not null
                     && entry.PayloadJson.Contains($"\"mutationId\":\"{mutationId}\"", StringComparison.Ordinal)
                     && entry.PayloadJson.Contains("\"operation\":\"photo_capture\"", StringComparison.Ordinal)
                     && entry.PayloadJson.Contains("\"context\":\"during_cro\"", StringComparison.Ordinal)
                     && entry.PayloadJson.Contains("\"croGasShotKey\":\"nameplate\"", StringComparison.Ordinal));
    }

    [Fact]
    public async Task Subcontractor_mobile_sync_batch_applies_cro_gas_upsert_and_returns_it_in_workflow()
    {
        using var context = await PrepareMobileSyncBatchContext(collectGasForCro: true);

        await UnlockDuringForCroContext(context);

        var nameplatePhoto = await UploadCompletedForemanMedia(
            context.SubcontractorClient,
            context.OrderId,
            "during_cro",
            $"cro-batch-nameplate-{Guid.NewGuid():N}",
            shotKey: "nameplate");
        var scalePhoto = await UploadCompletedForemanMedia(
            context.SubcontractorClient,
            context.OrderId,
            "during_cro",
            $"cro-batch-scale-{Guid.NewGuid():N}",
            shotKey: "scale_with_cylinder");

        var mutationId = $"mut-cro-upsert-{Guid.NewGuid():N}";
        var response = await context.SubcontractorClient.PostAsJsonAsync(
            "/api/orders-v2/mobile-sync/batch",
            new
            {
                mutations = new[]
                {
                    new
                    {
                        mutationId,
                        orderId = context.OrderId,
                        type = "workflow",
                        deviceId = "device-001",
                        createdAt = "2026-03-24T10:15:00.000Z",
                        payload = new
                        {
                            operation = "cro_gas_upsert",
                            syncRefId = "sync-cro-upsert-1",
                            mode = "measured",
                            quantityKg = "8.25",
                            nameplateMediaId = nameplatePhoto.MediaId,
                            scaleWithCylinderMediaId = scalePhoto.MediaId,
                        },
                        baseVersion = (long?)null,
                    },
                },
            });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<OrdersV2MobileSyncBatchResponse>();
        Assert.NotNull(payload);
        var result = Assert.Single(payload.Results);
        Assert.Equal(mutationId, result.MutationId);
        Assert.Equal("applied", result.Status);
        Assert.NotNull(result.ServerVersion);
        Assert.Null(result.ErrorCode);

        var workflowResponse = await context.SubcontractorClient.GetAsync($"/api/orders-v2/orders/{context.OrderId}/foreman-workflow");
        Assert.Equal(HttpStatusCode.OK, workflowResponse.StatusCode);
        var workflow = await workflowResponse.Content.ReadFromJsonAsync<JsonObject>();
        Assert.NotNull(workflow);

        var croGas = workflow["croGas"]?.AsObject();
        Assert.NotNull(croGas);
        Assert.Equal("measured", croGas["status"]?.GetValue<string>());
        Assert.Equal("8.25", croGas["quantityKg"]?.GetValue<string>());
        Assert.True((croGas["revision"]?.GetValue<long>() ?? 0) > 0);
        Assert.Equal("foreman", croGas["authority"]?.GetValue<string>());

        var photos = croGas["photos"]?.AsObject();
        Assert.NotNull(photos);
        Assert.Equal(nameplatePhoto.MediaId, photos["nameplate"]?["mediaId"]?.GetValue<string>());
        Assert.Equal(scalePhoto.MediaId, photos["scaleWithCylinder"]?["mediaId"]?.GetValue<string>());
    }

    [Fact]
    public async Task During_completion_requires_cro_gas_when_coordinator_marked_cro_collection()
    {
        using var context = await PrepareMobileSyncBatchContext(collectGasForCro: true);

        await UnlockDuringForCroContext(context);

        var objectId = $"cro-required-obj-{Guid.NewGuid():N}";
        var createObject = await context.SubcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow/during/objects",
            new
            {
                objectId,
                name = "Agregat CRO wymagany",
                mutationId = $"mut-object-cro-required-{Guid.NewGuid():N}",
            });
        Assert.Equal(HttpStatusCode.OK, createObject.StatusCode);

        var frontPhoto = await UploadCompletedForemanMedia(context.SubcontractorClient, context.OrderId, "during", $"front-cro-required-{Guid.NewGuid():N}", objectId, "front");
        var leftPhoto = await UploadCompletedForemanMedia(context.SubcontractorClient, context.OrderId, "during", $"left-cro-required-{Guid.NewGuid():N}", objectId, "left");
        var rightPhoto = await UploadCompletedForemanMedia(context.SubcontractorClient, context.OrderId, "during", $"right-cro-required-{Guid.NewGuid():N}", objectId, "right");
        var backPhoto = await UploadCompletedForemanMedia(context.SubcontractorClient, context.OrderId, "during", $"back-cro-required-{Guid.NewGuid():N}", objectId, "back");

        foreach (var item in new[]
                 {
                     (ShotKey: "front", Photo: frontPhoto),
                     (ShotKey: "left", Photo: leftPhoto),
                     (ShotKey: "right", Photo: rightPhoto),
                     (ShotKey: "back", Photo: backPhoto),
                 })
        {
            var shotSubmit = await context.SubcontractorClient.PutAsJsonAsync(
                $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow/during/objects/{objectId}/shots/{item.ShotKey}",
                new
                {
                    clientPhotoId = item.Photo.ClientMediaId,
                    mediaId = item.Photo.MediaId,
                    mutationId = $"mut-shot-cro-required-{item.ShotKey}-{Guid.NewGuid():N}",
                });
            Assert.Equal(HttpStatusCode.OK, shotSubmit.StatusCode);
        }

        var completeDuring = await context.SubcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow/during/complete",
            CreateDuringCompleteRequest(
                [
                    new DuringObjectSnapshotPayload(
                        objectId,
                        new DuringPhotoRefPayload(frontPhoto.ClientMediaId, frontPhoto.MediaId),
                        new DuringPhotoRefPayload(leftPhoto.ClientMediaId, leftPhoto.MediaId),
                        new DuringPhotoRefPayload(rightPhoto.ClientMediaId, rightPhoto.MediaId),
                        new DuringPhotoRefPayload(backPhoto.ClientMediaId, backPhoto.MediaId))
                ],
                croGas: null,
                mutationId: $"mut-during-complete-cro-required-{Guid.NewGuid():N}"));
        Assert.Equal(HttpStatusCode.Conflict, completeDuring.StatusCode);
        var error = await completeDuring.Content.ReadFromJsonAsync<JsonObject>();
        Assert.NotNull(error);
        Assert.Equal("FOREMAN_CRO_GAS_REQUIRED", error["code"]?.GetValue<string>());

        var workflow = await context.SubcontractorClient.GetFromJsonAsync<JsonObject>(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow");
        Assert.NotNull(workflow);
        var stepStatuses = workflow["stepStatuses"]?.AsObject();
        var workflowProgress = workflow["workflowProgress"]?.AsObject();
        Assert.NotNull(stepStatuses);
        Assert.NotNull(workflowProgress);
        Assert.Equal("in_progress", stepStatuses["during"]?.GetValue<string>());
        Assert.Equal("blocked", stepStatuses["after"]?.GetValue<string>());
        Assert.Equal("during", workflowProgress["currentStep"]?.GetValue<string>());
    }

    [Fact]
    public async Task Foreman_measured_cro_photos_from_mobile_are_returned_in_workflow_and_previewable_in_workDocumentation()
    {
        using var context = await PrepareMobileSyncBatchContext(collectGasForCro: true);

        var beforePhotos = new[]
        {
            await UploadCompletedForemanMedia(context.SubcontractorClient, context.OrderId, "before", $"before-cro-mobile-1-{Guid.NewGuid():N}"),
            await UploadCompletedForemanMedia(context.SubcontractorClient, context.OrderId, "before", $"before-cro-mobile-2-{Guid.NewGuid():N}"),
            await UploadCompletedForemanMedia(context.SubcontractorClient, context.OrderId, "before", $"before-cro-mobile-3-{Guid.NewGuid():N}"),
        };

        var beforeSubmit = await context.SubcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow/before/submit",
            CreateBeforeSubmitRequest(beforePhotos, mutationId: $"mut-before-submit-cro-mobile-{Guid.NewGuid():N}"));
        Assert.Equal(HttpStatusCode.OK, beforeSubmit.StatusCode);

        var approveBefore = await context.CoordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow/before/decision",
            new
            {
                decision = "approved",
                note = "Koordynator odblokowuje krok W_TRAKCIE dla testu CRO mobile",
                mutationId = $"mut-before-approved-cro-mobile-{Guid.NewGuid():N}",
            });
        Assert.Equal(HttpStatusCode.OK, approveBefore.StatusCode);

        var objectId = $"cro-mobile-obj-{Guid.NewGuid():N}";
        var createObject = await context.SubcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow/during/objects",
            new
            {
                objectId,
                name = "Agregat CRO mobile",
                mutationId = $"mut-object-cro-mobile-{Guid.NewGuid():N}",
            });
        Assert.Equal(HttpStatusCode.OK, createObject.StatusCode);

        var frontPhoto = await UploadCompletedForemanMedia(context.SubcontractorClient, context.OrderId, "during", $"front-cro-mobile-{Guid.NewGuid():N}", objectId, "front");
        var leftPhoto = await UploadCompletedForemanMedia(context.SubcontractorClient, context.OrderId, "during", $"left-cro-mobile-{Guid.NewGuid():N}", objectId, "left");
        var rightPhoto = await UploadCompletedForemanMedia(context.SubcontractorClient, context.OrderId, "during", $"right-cro-mobile-{Guid.NewGuid():N}", objectId, "right");
        var backPhoto = await UploadCompletedForemanMedia(context.SubcontractorClient, context.OrderId, "during", $"back-cro-mobile-{Guid.NewGuid():N}", objectId, "back");

        foreach (var item in new[]
                 {
                     (ShotKey: "front", Photo: frontPhoto),
                     (ShotKey: "left", Photo: leftPhoto),
                     (ShotKey: "right", Photo: rightPhoto),
                     (ShotKey: "back", Photo: backPhoto),
                 })
        {
            var shotSubmit = await context.SubcontractorClient.PutAsJsonAsync(
                $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow/during/objects/{objectId}/shots/{item.ShotKey}",
                new
                {
                    clientPhotoId = item.Photo.ClientMediaId,
                    mediaId = item.Photo.MediaId,
                    mutationId = $"mut-shot-cro-mobile-{item.ShotKey}-{Guid.NewGuid():N}",
                });
            Assert.Equal(HttpStatusCode.OK, shotSubmit.StatusCode);
        }

        var nameplatePhoto = await UploadCompletedForemanMedia(
            context.SubcontractorClient,
            context.OrderId,
            "during_cro",
            $"cro-nameplate-mobile-{Guid.NewGuid():N}",
            shotKey: "nameplate");
        var scalePhoto = await UploadCompletedForemanMedia(
            context.SubcontractorClient,
            context.OrderId,
            "during_cro",
            $"cro-scale-mobile-{Guid.NewGuid():N}",
            shotKey: "scale_with_cylinder");

        var completeDuring = await context.SubcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow/during/complete",
            CreateDuringCompleteRequest(
                [
                    new DuringObjectSnapshotPayload(
                        objectId,
                        new DuringPhotoRefPayload(frontPhoto.ClientMediaId, frontPhoto.MediaId),
                        new DuringPhotoRefPayload(leftPhoto.ClientMediaId, leftPhoto.MediaId),
                        new DuringPhotoRefPayload(rightPhoto.ClientMediaId, rightPhoto.MediaId),
                        new DuringPhotoRefPayload(backPhoto.ClientMediaId, backPhoto.MediaId))
                ],
                new
                {
                    mode = "measured",
                    quantityKg = "12.5",
                    nameplate = new
                    {
                        clientPhotoId = nameplatePhoto.ClientMediaId,
                        mediaId = nameplatePhoto.MediaId,
                    },
                    scaleWithCylinder = new
                    {
                        clientPhotoId = scalePhoto.ClientMediaId,
                        mediaId = scalePhoto.MediaId,
                    },
                },
                mutationId: $"mut-during-complete-cro-mobile-{Guid.NewGuid():N}"));
        Assert.Equal(HttpStatusCode.OK, completeDuring.StatusCode);

        var workflowResponse = await context.CoordinatorClient.GetAsync($"/api/orders-v2/orders/{context.OrderId}/foreman-workflow");
        Assert.Equal(HttpStatusCode.OK, workflowResponse.StatusCode);
        var workflow = await workflowResponse.Content.ReadFromJsonAsync<JsonObject>();
        Assert.NotNull(workflow);

        var croGas = workflow["croGas"]?.AsObject();
        Assert.NotNull(croGas);
        Assert.Equal("measured", croGas["status"]?.GetValue<string>());
        Assert.Equal("12.5", croGas["quantityKg"]?.GetValue<string>());
        Assert.True((croGas["revision"]?.GetValue<long>() ?? 0) > 0);
        Assert.Equal("foreman", croGas["authority"]?.GetValue<string>());

        var photos = croGas["photos"]?.AsObject();
        Assert.NotNull(photos);
        var nameplate = photos["nameplate"]?.AsObject();
        var scaleWithCylinder = photos["scaleWithCylinder"]?.AsObject();
        Assert.NotNull(nameplate);
        Assert.NotNull(scaleWithCylinder);
        Assert.Equal(nameplatePhoto.MediaId, nameplate["mediaId"]?.GetValue<string>());
        Assert.Equal(scalePhoto.MediaId, scaleWithCylinder["mediaId"]?.GetValue<string>());

        var nameplatePreview = await context.CoordinatorClient.GetAsync($"/api/orders-v2/orders/{context.OrderId}/foreman-media/{nameplatePhoto.MediaId}/preview");
        Assert.Equal(HttpStatusCode.OK, nameplatePreview.StatusCode);
        Assert.Equal("image/jpeg", nameplatePreview.Content.Headers.ContentType?.MediaType);

        var scalePreview = await context.CoordinatorClient.GetAsync($"/api/orders-v2/orders/{context.OrderId}/foreman-media/{scalePhoto.MediaId}/preview");
        Assert.Equal(HttpStatusCode.OK, scalePreview.StatusCode);
        Assert.Equal("image/jpeg", scalePreview.Content.Headers.ContentType?.MediaType);

        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
        var completedPayload = await db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == context.OrderId && x.EventType == "ForemanDuringCompleted")
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .Select(x => x.PayloadJson)
            .FirstOrDefaultAsync();

        Assert.NotNull(completedPayload);
        Assert.Contains($"\"mediaId\":\"{nameplatePhoto.MediaId}\"", completedPayload, StringComparison.Ordinal);
        Assert.Contains($"\"clientPhotoId\":\"{nameplatePhoto.ClientMediaId}\"", completedPayload, StringComparison.Ordinal);
        Assert.Contains($"\"mediaId\":\"{scalePhoto.MediaId}\"", completedPayload, StringComparison.Ordinal);
        Assert.Contains($"\"clientPhotoId\":\"{scalePhoto.ClientMediaId}\"", completedPayload, StringComparison.Ordinal);

        var croMediaCompletedPayloads = await db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == context.OrderId && x.EventType == "ForemanMediaCompleted")
            .OrderBy(x => x.OccurredAt)
            .ThenBy(x => x.Id)
            .Select(x => x.PayloadJson)
            .ToListAsync();

        Assert.Contains(
            croMediaCompletedPayloads,
            payload => payload is not null
                       && payload.Contains($"\"mediaId\":\"{nameplatePhoto.MediaId}\"", StringComparison.Ordinal)
                       && payload.Contains("\"context\":\"during_cro\"", StringComparison.Ordinal)
                       && payload.Contains("\"shotKey\":\"nameplate\"", StringComparison.Ordinal));
        Assert.Contains(
            croMediaCompletedPayloads,
            payload => payload is not null
                       && payload.Contains($"\"mediaId\":\"{scalePhoto.MediaId}\"", StringComparison.Ordinal)
                       && payload.Contains("\"context\":\"during_cro\"", StringComparison.Ordinal)
                       && payload.Contains("\"shotKey\":\"scale_with_cylinder\"", StringComparison.Ordinal));
    }

    [Fact]
    public async Task Foreman_deferred_cro_choice_is_persisted_before_during_completion_and_survives_refresh()
    {
        using var context = await PrepareMobileSyncBatchContext(collectGasForCro: true);

        await UnlockDuringForCroContext(context);

        var saveResponse = await context.SubcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow/during/cro",
            new
            {
                mode = "deferred_to_coordinator",
                mutationId = $"mut-during-cro-deferred-{Guid.NewGuid():N}",
            });

        Assert.Equal(HttpStatusCode.OK, saveResponse.StatusCode);

        var workflowResponse = await context.SubcontractorClient.GetAsync($"/api/orders-v2/orders/{context.OrderId}/foreman-workflow");
        Assert.Equal(HttpStatusCode.OK, workflowResponse.StatusCode);
        var workflow = await workflowResponse.Content.ReadFromJsonAsync<JsonObject>();
        Assert.NotNull(workflow);

        var croGas = workflow["croGas"]?.AsObject();
        Assert.NotNull(croGas);
        Assert.True(croGas["required"]?.GetValue<bool>());
        Assert.Equal("deferred_to_coordinator", croGas["status"]?.GetValue<string>());
        Assert.Null(croGas["quantityKg"]?.GetValue<string>());
        Assert.False(croGas["isBlockingDuringCompletion"]?.GetValue<bool>() ?? true);
        Assert.True((croGas["revision"]?.GetValue<long>() ?? 0) > 0);
        Assert.Equal("foreman", croGas["authority"]?.GetValue<string>());
    }

    [Fact]
    public async Task Generate_work_documentation_pdf_blocks_deferred_cro_before_rendering()
    {
        using var context = await PrepareMobileSyncBatchContext(collectGasForCro: true);

        await UnlockDuringForCroContext(context);

        var objectId = $"cro-deferred-generate-obj-{Guid.NewGuid():N}";
        var createObject = await context.SubcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow/during/objects",
            new
            {
                objectId,
                name = "Agregat CRO deferred",
                mutationId = $"mut-object-cro-deferred-generate-{Guid.NewGuid():N}",
            });
        Assert.Equal(HttpStatusCode.OK, createObject.StatusCode);

        var frontPhoto = await UploadCompletedForemanMedia(context.SubcontractorClient, context.OrderId, "during", $"front-cro-deferred-generate-{Guid.NewGuid():N}", objectId, "front");
        var leftPhoto = await UploadCompletedForemanMedia(context.SubcontractorClient, context.OrderId, "during", $"left-cro-deferred-generate-{Guid.NewGuid():N}", objectId, "left");
        var rightPhoto = await UploadCompletedForemanMedia(context.SubcontractorClient, context.OrderId, "during", $"right-cro-deferred-generate-{Guid.NewGuid():N}", objectId, "right");
        var backPhoto = await UploadCompletedForemanMedia(context.SubcontractorClient, context.OrderId, "during", $"back-cro-deferred-generate-{Guid.NewGuid():N}", objectId, "back");

        foreach (var item in new[]
                 {
                     (ShotKey: "front", Photo: frontPhoto),
                     (ShotKey: "left", Photo: leftPhoto),
                     (ShotKey: "right", Photo: rightPhoto),
                     (ShotKey: "back", Photo: backPhoto),
                 })
        {
            var shotSubmit = await context.SubcontractorClient.PutAsJsonAsync(
                $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow/during/objects/{objectId}/shots/{item.ShotKey}",
                new
                {
                    clientPhotoId = item.Photo.ClientMediaId,
                    mediaId = item.Photo.MediaId,
                    mutationId = $"mut-shot-cro-deferred-generate-{item.ShotKey}-{Guid.NewGuid():N}",
                });
            Assert.Equal(HttpStatusCode.OK, shotSubmit.StatusCode);
        }

        var completeDuring = await context.SubcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow/during/complete",
            CreateDuringCompleteRequest(
                [
                    new DuringObjectSnapshotPayload(
                        objectId,
                        new DuringPhotoRefPayload(frontPhoto.ClientMediaId, frontPhoto.MediaId),
                        new DuringPhotoRefPayload(leftPhoto.ClientMediaId, leftPhoto.MediaId),
                        new DuringPhotoRefPayload(rightPhoto.ClientMediaId, rightPhoto.MediaId),
                        new DuringPhotoRefPayload(backPhoto.ClientMediaId, backPhoto.MediaId))
                ],
                new
                {
                    mode = "deferred_to_coordinator",
                    quantityKg = (string?)null,
                },
                mutationId: $"mut-during-complete-cro-deferred-generate-{Guid.NewGuid():N}"));
        Assert.Equal(HttpStatusCode.OK, completeDuring.StatusCode);

        var generate = await context.CoordinatorClient.PostAsync(
            $"/api/orders-v2/orders/{context.OrderId}/work-documentation/generated-pdf/generate",
            content: null);

        Assert.Equal(HttpStatusCode.Conflict, generate.StatusCode);
        var error = await generate.Content.ReadFromJsonAsync<JsonObject>();
        Assert.NotNull(error);
        Assert.Equal("VALIDATION_WORK_DOCUMENTATION_CRO_GAS_REQUIRED", error["code"]?.GetValue<string>());

        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
        var generatedHistoryCount = await db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .CountAsync(x => x.OrderId == context.OrderId && x.EventType == "GeneratedWorkDocumentationPdfUpdated");
        Assert.Equal(0, generatedHistoryCount);

        var markDone = await context.CoordinatorClient.PostAsync(
            $"/api/orders-v2/orders/{context.OrderId}/transitions/MarkExecutionDone",
            content: null);

        Assert.Equal(HttpStatusCode.Conflict, markDone.StatusCode);
        var markDoneError = await markDone.Content.ReadFromJsonAsync<JsonObject>();
        Assert.NotNull(markDoneError);
        Assert.Equal("VALIDATION_WORK_DOCUMENTATION_CRO_GAS_REQUIRED", markDoneError["code"]?.GetValue<string>());
    }

    [Fact]
    public async Task Foreman_partial_cro_photo_save_is_returned_in_workflow_as_pending_measurement()
    {
        using var context = await PrepareMobileSyncBatchContext(collectGasForCro: true);

        await UnlockDuringForCroContext(context);

        var nameplatePhoto = await UploadCompletedForemanMedia(
            context.SubcontractorClient,
            context.OrderId,
            "during_cro",
            $"cro-partial-nameplate-{Guid.NewGuid():N}",
            shotKey: "nameplate");

        var saveResponse = await context.SubcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow/during/cro",
            new
            {
                mode = "measured",
                nameplate = new
                {
                    clientPhotoId = nameplatePhoto.ClientMediaId,
                    mediaId = nameplatePhoto.MediaId,
                },
                mutationId = $"mut-during-cro-partial-nameplate-{Guid.NewGuid():N}",
            });

        Assert.Equal(HttpStatusCode.OK, saveResponse.StatusCode);

        var workflowResponse = await context.SubcontractorClient.GetAsync($"/api/orders-v2/orders/{context.OrderId}/foreman-workflow");
        Assert.Equal(HttpStatusCode.OK, workflowResponse.StatusCode);
        var workflow = await workflowResponse.Content.ReadFromJsonAsync<JsonObject>();
        Assert.NotNull(workflow);

        var croGas = workflow["croGas"]?.AsObject();
        Assert.NotNull(croGas);
        Assert.True(croGas["required"]?.GetValue<bool>());
        Assert.Equal("pending_measurement", croGas["status"]?.GetValue<string>());
        Assert.Null(croGas["quantityKg"]?.GetValue<string>());
        Assert.True(croGas["isBlockingDuringCompletion"]?.GetValue<bool>() ?? false);
        Assert.True((croGas["revision"]?.GetValue<long>() ?? 0) > 0);
        Assert.Equal("foreman", croGas["authority"]?.GetValue<string>());

        var photos = croGas["photos"]?.AsObject();
        Assert.NotNull(photos);
        Assert.Equal(nameplatePhoto.MediaId, photos["nameplate"]?["mediaId"]?.GetValue<string>());
        Assert.Null(photos["scaleWithCylinder"]);
    }

    [Fact]
    public async Task Foreman_measured_cro_saved_before_during_completion_is_returned_in_workflow_after_refresh()
    {
        using var context = await PrepareMobileSyncBatchContext(collectGasForCro: true);

        await UnlockDuringForCroContext(context);

        var nameplatePhoto = await UploadCompletedForemanMedia(
            context.SubcontractorClient,
            context.OrderId,
            "during_cro",
            $"cro-partial-nameplate-{Guid.NewGuid():N}",
            shotKey: "nameplate");
        var scalePhoto = await UploadCompletedForemanMedia(
            context.SubcontractorClient,
            context.OrderId,
            "during_cro",
            $"cro-partial-scale-{Guid.NewGuid():N}",
            shotKey: "scale_with_cylinder");

        var saveResponse = await context.SubcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow/during/cro",
            new
            {
                mode = "measured",
                quantityKg = "8.25",
                nameplate = new
                {
                    clientPhotoId = nameplatePhoto.ClientMediaId,
                    mediaId = nameplatePhoto.MediaId,
                },
                scaleWithCylinder = new
                {
                    clientPhotoId = scalePhoto.ClientMediaId,
                    mediaId = scalePhoto.MediaId,
                },
                mutationId = $"mut-during-cro-measured-{Guid.NewGuid():N}",
            });

        Assert.Equal(HttpStatusCode.OK, saveResponse.StatusCode);

        var workflowResponse = await context.SubcontractorClient.GetAsync($"/api/orders-v2/orders/{context.OrderId}/foreman-workflow");
        Assert.Equal(HttpStatusCode.OK, workflowResponse.StatusCode);
        var workflow = await workflowResponse.Content.ReadFromJsonAsync<JsonObject>();
        Assert.NotNull(workflow);

        var croGas = workflow["croGas"]?.AsObject();
        Assert.NotNull(croGas);
        Assert.Equal("measured", croGas["status"]?.GetValue<string>());
        Assert.Equal("8.25", croGas["quantityKg"]?.GetValue<string>());
        Assert.False(croGas["isBlockingDuringCompletion"]?.GetValue<bool>() ?? true);
        Assert.True((croGas["revision"]?.GetValue<long>() ?? 0) > 0);
        Assert.Equal("foreman", croGas["authority"]?.GetValue<string>());

        var photos = croGas["photos"]?.AsObject();
        Assert.NotNull(photos);
        Assert.Equal(nameplatePhoto.MediaId, photos["nameplate"]?["mediaId"]?.GetValue<string>());
        Assert.Equal(scalePhoto.MediaId, photos["scaleWithCylinder"]?["mediaId"]?.GetValue<string>());
    }

    [Fact]
    public async Task Foreman_cro_clear_removes_measured_data_and_resets_workflow_state()
    {
        using var context = await PrepareMobileSyncBatchContext(collectGasForCro: true);

        await UnlockDuringForCroContext(context);

        var nameplatePhoto = await UploadCompletedForemanMedia(
            context.SubcontractorClient,
            context.OrderId,
            "during_cro",
            $"cro-clear-nameplate-{Guid.NewGuid():N}",
            shotKey: "nameplate");
        var scalePhoto = await UploadCompletedForemanMedia(
            context.SubcontractorClient,
            context.OrderId,
            "during_cro",
            $"cro-clear-scale-{Guid.NewGuid():N}",
            shotKey: "scale_with_cylinder");

        var saveResponse = await context.SubcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow/during/cro",
            new
            {
                mode = "measured",
                quantityKg = "8.25",
                nameplate = new
                {
                    clientPhotoId = nameplatePhoto.ClientMediaId,
                    mediaId = nameplatePhoto.MediaId,
                },
                scaleWithCylinder = new
                {
                    clientPhotoId = scalePhoto.ClientMediaId,
                    mediaId = scalePhoto.MediaId,
                },
                mutationId = $"mut-during-cro-measured-before-clear-{Guid.NewGuid():N}",
            });
        Assert.Equal(HttpStatusCode.OK, saveResponse.StatusCode);

        var clearResponse = await context.SubcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow/during/cro/clear",
            new
            {
                mutationId = $"mut-during-cro-clear-{Guid.NewGuid():N}",
            });
        Assert.Equal(HttpStatusCode.OK, clearResponse.StatusCode);

        var workflowResponse = await context.SubcontractorClient.GetAsync($"/api/orders-v2/orders/{context.OrderId}/foreman-workflow");
        Assert.Equal(HttpStatusCode.OK, workflowResponse.StatusCode);
        var workflow = await workflowResponse.Content.ReadFromJsonAsync<JsonObject>();
        Assert.NotNull(workflow);

        var croGas = workflow["croGas"]?.AsObject();
        Assert.NotNull(croGas);
        Assert.True(croGas["required"]?.GetValue<bool>());
        Assert.Equal("deferred_to_coordinator", croGas["status"]?.GetValue<string>());
        Assert.Null(croGas["quantityKg"]?.GetValue<string>());
        Assert.False(croGas["isBlockingDuringCompletion"]?.GetValue<bool>() ?? true);
        Assert.True((croGas["revision"]?.GetValue<long>() ?? 0) > 0);
        Assert.Equal("foreman", croGas["authority"]?.GetValue<string>());

        var photos = croGas["photos"]?.AsObject();
        Assert.NotNull(photos);
        Assert.Null(photos["nameplate"]);
        Assert.Null(photos["scaleWithCylinder"]);

        var nameplatePreviewResponse = await context.SubcontractorClient.GetAsync(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-media/{nameplatePhoto.MediaId}/preview");
        Assert.Equal(HttpStatusCode.NotFound, nameplatePreviewResponse.StatusCode);

        var scalePreviewResponse = await context.SubcontractorClient.GetAsync(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-media/{scalePhoto.MediaId}/preview");
        Assert.Equal(HttpStatusCode.NotFound, scalePreviewResponse.StatusCode);

        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
        var archiveEntries = await db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == context.OrderId && x.EventType == "ForemanMediaArchived")
            .Select(x => x.PayloadJson)
            .ToListAsync();

        Assert.Contains(
            archiveEntries,
            payload => payload is not null
                       && payload.Contains($"\"mediaId\":\"{nameplatePhoto.MediaId}\"", StringComparison.Ordinal)
                       && payload.Contains("\"context\":\"during_cro\"", StringComparison.Ordinal)
                       && payload.Contains("\"reason\":\"deleted\"", StringComparison.Ordinal));
        Assert.Contains(
            archiveEntries,
            payload => payload is not null
                       && payload.Contains($"\"mediaId\":\"{scalePhoto.MediaId}\"", StringComparison.Ordinal)
                       && payload.Contains("\"context\":\"during_cro\"", StringComparison.Ordinal)
                       && payload.Contains("\"reason\":\"deleted\"", StringComparison.Ordinal));
    }

    [Fact]
    public async Task Subcontractor_mobile_sync_batch_cro_gas_clear_archives_photos_and_resets_workflow_state()
    {
        using var context = await PrepareMobileSyncBatchContext(collectGasForCro: true);

        await UnlockDuringForCroContext(context);

        var nameplatePhoto = await UploadCompletedForemanMedia(
            context.SubcontractorClient,
            context.OrderId,
            "during_cro",
            $"cro-batch-clear-nameplate-{Guid.NewGuid():N}",
            shotKey: "nameplate");
        var scalePhoto = await UploadCompletedForemanMedia(
            context.SubcontractorClient,
            context.OrderId,
            "during_cro",
            $"cro-batch-clear-scale-{Guid.NewGuid():N}",
            shotKey: "scale_with_cylinder");

        var saveResponse = await context.SubcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow/during/cro",
            new
            {
                mode = "measured",
                quantityKg = "11.40",
                nameplate = new
                {
                    clientPhotoId = nameplatePhoto.ClientMediaId,
                    mediaId = nameplatePhoto.MediaId,
                },
                scaleWithCylinder = new
                {
                    clientPhotoId = scalePhoto.ClientMediaId,
                    mediaId = scalePhoto.MediaId,
                },
                mutationId = $"mut-during-cro-measured-before-batch-clear-{Guid.NewGuid():N}",
            });
        Assert.Equal(HttpStatusCode.OK, saveResponse.StatusCode);

        var mutationId = $"mut-cro-clear-batch-{Guid.NewGuid():N}";
        var response = await context.SubcontractorClient.PostAsJsonAsync(
            "/api/orders-v2/mobile-sync/batch",
            new
            {
                mutations = new[]
                {
                    new
                    {
                        mutationId,
                        orderId = context.OrderId,
                        type = "workflow",
                        deviceId = "device-001",
                        createdAt = "2026-03-24T10:21:00.000Z",
                        payload = new
                        {
                            operation = "cro_gas_clear",
                            syncRefId = "sync-cro-clear-1",
                        },
                        baseVersion = (long?)null,
                    },
                },
            });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<OrdersV2MobileSyncBatchResponse>();
        Assert.NotNull(payload);
        var result = Assert.Single(payload.Results);
        Assert.Equal(mutationId, result.MutationId);
        Assert.Equal("applied", result.Status);
        Assert.NotNull(result.ServerVersion);
        Assert.Null(result.ErrorCode);

        var workflowResponse = await context.SubcontractorClient.GetAsync($"/api/orders-v2/orders/{context.OrderId}/foreman-workflow");
        Assert.Equal(HttpStatusCode.OK, workflowResponse.StatusCode);
        var workflow = await workflowResponse.Content.ReadFromJsonAsync<JsonObject>();
        Assert.NotNull(workflow);

        var croGas = workflow["croGas"]?.AsObject();
        Assert.NotNull(croGas);
        Assert.True(croGas["required"]?.GetValue<bool>());
        Assert.Equal("deferred_to_coordinator", croGas["status"]?.GetValue<string>());
        Assert.Null(croGas["quantityKg"]?.GetValue<string>());

        var photos = croGas["photos"]?.AsObject();
        Assert.NotNull(photos);
        Assert.Null(photos["nameplate"]);
        Assert.Null(photos["scaleWithCylinder"]);

        var nameplatePreviewResponse = await context.SubcontractorClient.GetAsync(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-media/{nameplatePhoto.MediaId}/preview");
        Assert.Equal(HttpStatusCode.NotFound, nameplatePreviewResponse.StatusCode);

        var scalePreviewResponse = await context.SubcontractorClient.GetAsync(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-media/{scalePhoto.MediaId}/preview");
        Assert.Equal(HttpStatusCode.NotFound, scalePreviewResponse.StatusCode);

        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
        var archiveEntries = await db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == context.OrderId && x.EventType == "ForemanMediaArchived")
            .Select(x => x.PayloadJson)
            .ToListAsync();

        Assert.Contains(
            archiveEntries,
            item => item is not null
                    && item.Contains($"\"mediaId\":\"{nameplatePhoto.MediaId}\"", StringComparison.Ordinal)
                    && item.Contains("\"context\":\"during_cro\"", StringComparison.Ordinal)
                    && item.Contains("\"reason\":\"deleted\"", StringComparison.Ordinal)
                    && item.Contains($"\"mutationId\":\"{mutationId}\"", StringComparison.Ordinal));
        Assert.Contains(
            archiveEntries,
            item => item is not null
                    && item.Contains($"\"mediaId\":\"{scalePhoto.MediaId}\"", StringComparison.Ordinal)
                    && item.Contains("\"context\":\"during_cro\"", StringComparison.Ordinal)
                    && item.Contains("\"reason\":\"deleted\"", StringComparison.Ordinal)
                    && item.Contains($"\"mutationId\":\"{mutationId}\"", StringComparison.Ordinal));
    }

    [Fact]
    public async Task Subcontractor_mobile_sync_batch_returns_field_error_for_too_long_mutation_id()
    {
        using var context = await PrepareMobileSyncBatchContext();

        var response = await context.SubcontractorClient.PostAsJsonAsync(
            "/api/orders-v2/mobile-sync/batch",
            new
            {
                mutations = new[]
                {
                    new
                    {
                        mutationId = new string('m', 101),
                        orderId = context.OrderId,
                        type = "photo",
                        deviceId = "device-001",
                        createdAt = "2026-03-24T10:00:00.000Z",
                        payload = new
                        {
                            operation = "photo_capture",
                            syncRefId = "queue-local-1",
                            context = "during",
                            duringObjectId = "obj-1",
                            duringShotKey = "front",
                        },
                        baseVersion = (long?)null,
                    },
                },
            });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("VALIDATION_REQUIRED_FIELD", payload.Code);
        Assert.Contains(payload.FieldErrors ?? [], error => error.Field == "mutations[0].mutationId" && error.Message == "Maximum length is 100.");
    }

    [Fact]
    public async Task Subcontractor_mobile_sync_batch_returns_field_error_for_invalid_createdAt_format()
    {
        using var context = await PrepareMobileSyncBatchContext();

        var response = await context.SubcontractorClient.PostAsJsonAsync(
            "/api/orders-v2/mobile-sync/batch",
            new
            {
                mutations = new[]
                {
                    new
                    {
                        mutationId = "mut-invalid-created-at",
                        orderId = context.OrderId,
                        type = "photo",
                        deviceId = "device-001",
                        createdAt = "24-03-2026 10:00",
                        payload = new
                        {
                            operation = "photo_capture",
                            syncRefId = "queue-local-1",
                            context = "during",
                            duringObjectId = "obj-1",
                            duringShotKey = "front",
                        },
                        baseVersion = (long?)null,
                    },
                },
            });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("VALIDATION_REQUIRED_FIELD", payload.Code);
        Assert.Contains(payload.FieldErrors ?? [], error => error.Field == "mutations[0].createdAt" && error.Message == "Expected ISO 8601 timestamp.");
    }

    [Fact]
    public async Task Subcontractor_mobile_sync_batch_returns_field_errors_for_too_long_device_and_payload_ids()
    {
        using var context = await PrepareClientWarehouseDuringContext();
        var tooLong = new string('x', 101);

        var response = await context.SubcontractorClient.PostAsJsonAsync(
            "/api/orders-v2/mobile-sync/batch",
            new
            {
                mutations = new[]
                {
                    new
                    {
                        mutationId = "mut-too-long-fields",
                        orderId = context.OrderId,
                        type = "photo",
                        deviceId = tooLong,
                        createdAt = "2026-03-24T10:00:00.000Z",
                        payload = new
                        {
                            operation = "photo_capture",
                            syncRefId = tooLong,
                            context = "during",
                            duringObjectId = tooLong,
                            duringShotKey = "front",
                        },
                        baseVersion = (long?)null,
                    },
                },
            });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("VALIDATION_REQUIRED_FIELD", payload.Code);
        Assert.Contains(payload.FieldErrors ?? [], error => error.Field == "mutations[0].deviceId" && error.Message == "Maximum length is 100.");
        Assert.Contains(payload.FieldErrors ?? [], error => error.Field == "mutations[0].payload.syncRefId" && error.Message == "Maximum length is 100.");
        Assert.Contains(payload.FieldErrors ?? [], error => error.Field == "mutations[0].payload.duringObjectId" && error.Message == "Maximum length is 100.");
    }

    [Fact]
    public async Task Subcontractor_mobile_sync_batch_rejects_payloads_larger_than_limit_at_http_boundary()
    {
        using var context = await PrepareClientWarehouseDuringContext();

        var response = await context.SubcontractorClient.PostAsJsonAsync(
            "/api/orders-v2/mobile-sync/batch",
            new
            {
                mutations = new[]
                {
                    new
                    {
                        mutationId = "mut-oversized-payload",
                        orderId = context.OrderId,
                        type = "photo",
                        deviceId = "device-001",
                        createdAt = "2026-03-24T10:00:00.000Z",
                        payload = new
                        {
                            operation = "photo_capture",
                            syncRefId = "queue-local-1",
                            context = "during",
                            duringObjectId = "obj-1",
                            duringShotKey = "front",
                            blob = new string('z', (16 * 1024) + 1),
                        },
                        baseVersion = (long?)null,
                    },
                },
            });

        Assert.Equal((HttpStatusCode)413, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("PAYLOAD_TOO_LARGE", payload.Code);
        Assert.Contains(payload.FieldErrors ?? [], error => error.Field == "mutations[0].payload" && error.Message == "Payload must not exceed 16384 bytes.");
    }

    [Fact]
    public async Task Subcontractor_mobile_sync_batch_accepts_workflow_during_object_upsert_and_records_owner_history()
    {
        using var context = await PrepareMobileSyncBatchContext();

        var mutationId = "mut-workflow-object-1";
        var response = await context.SubcontractorClient.PostAsJsonAsync(
            "/api/orders-v2/mobile-sync/batch",
            new
            {
                mutations = new[]
                {
                    new
                    {
                        mutationId,
                        orderId = context.OrderId,
                        type = "workflow",
                        deviceId = "device-001",
                        createdAt = "2026-03-24T10:10:00.000Z",
                        payload = new
                        {
                            operation = "during_object_upsert",
                            syncRefId = "object-1",
                            duringObjectId = "object-1",
                            name = "Stol chlodniczy",
                        },
                        baseVersion = (long?)null,
                    },
                },
            });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<OrdersV2MobileSyncBatchResponse>();
        Assert.NotNull(payload);
        var result = Assert.Single(payload.Results);
        Assert.Equal(mutationId, result.MutationId);
        Assert.Equal("applied", result.Status);
        Assert.NotNull(result.ServerVersion);
        Assert.Null(result.ErrorCode);

        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
        var history = await db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == context.OrderId)
            .ToListAsync();

        Assert.Contains(
            history,
            entry => entry.EventType == "ForemanDuringObjectUpserted"
                     && entry.PayloadJson is not null
                     && entry.PayloadJson.Contains("\"objectId\":\"object-1\"", StringComparison.Ordinal)
                     && entry.PayloadJson.Contains("\"name\":\"Stol chlodniczy\"", StringComparison.Ordinal)
                     && entry.PayloadJson.Contains($"\"mutationId\":\"{mutationId}\"", StringComparison.Ordinal));
        Assert.Contains(
            history,
            entry => entry.EventType == "ForemanMobileSyncMutationApplied"
                     && entry.PayloadJson is not null
                     && entry.PayloadJson.Contains($"\"mutationId\":\"{mutationId}\"", StringComparison.Ordinal)
                     && entry.PayloadJson.Contains("\"type\":\"workflow\"", StringComparison.Ordinal)
                     && entry.PayloadJson.Contains("\"operation\":\"during_object_upsert\"", StringComparison.Ordinal));
    }

    [Fact]
    public async Task Subcontractor_mobile_sync_batch_routes_client_warehouse_during_object_upsert_to_owner_table_and_workflow_projection()
    {
        using var context = await PrepareMobileSyncBatchContext();

        var warehouseObjectId = Guid.NewGuid();
        var mutationId = "mut-workflow-client-warehouse-1";
        var response = await context.SubcontractorClient.PostAsJsonAsync(
            "/api/orders-v2/mobile-sync/batch",
            new
            {
                mutations = new[]
                {
                    new
                    {
                        mutationId,
                        orderId = context.OrderId,
                        type = "workflow",
                        deviceId = "device-001",
                        createdAt = "2026-03-24T10:10:00.000Z",
                        payload = new
                        {
                            operation = "during_object_upsert",
                            syncRefId = warehouseObjectId.ToString(),
                            duringObjectId = warehouseObjectId.ToString(),
                            name = "Szafa chlodnicza",
                            isClientWarehouse = true,
                        },
                        baseVersion = (long?)null,
                    },
                },
            });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<OrdersV2MobileSyncBatchResponse>();
        Assert.NotNull(payload);
        var result = Assert.Single(payload.Results);
        Assert.Equal(mutationId, result.MutationId);
        Assert.Equal("applied", result.Status);
        Assert.NotNull(result.ServerVersion);
        Assert.Null(result.ErrorCode);

        await using (var scope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
            var persistedObject = await db.Set<OrderV2WarehouseDeliveryObjectEntity>()
                .AsNoTracking()
                .SingleOrDefaultAsync(x => x.OrderId == context.OrderId && x.Id == warehouseObjectId);

            Assert.NotNull(persistedObject);
            Assert.Equal("Szafa chlodnicza", persistedObject.Name);
            Assert.Equal("Magazyn klienta", persistedObject.Tag);
            Assert.Equal("Do wysyłki (magazyn klienta)", persistedObject.Status);

            var history = await db.Set<OrderV2HistoryEntryEntity>()
                .AsNoTracking()
                .Where(x => x.OrderId == context.OrderId)
                .ToListAsync();

            Assert.Contains(
                history,
                entry => entry.EventType == "ForemanDuringObjectUpserted"
                         && entry.PayloadJson is not null
                         && entry.PayloadJson.Contains($"\"objectId\":\"{warehouseObjectId}\"", StringComparison.Ordinal)
                         && entry.PayloadJson.Contains("\"isClientWarehouse\":true", StringComparison.Ordinal)
                         && entry.PayloadJson.Contains($"\"warehouseObjectId\":\"{warehouseObjectId}\"", StringComparison.Ordinal));
            Assert.Contains(
                history,
                entry => entry.EventType == "ForemanMobileSyncMutationApplied"
                         && entry.PayloadJson is not null
                         && entry.PayloadJson.Contains($"\"mutationId\":\"{mutationId}\"", StringComparison.Ordinal)
                         && entry.PayloadJson.Contains("\"operation\":\"during_object_upsert\"", StringComparison.Ordinal)
                         && entry.PayloadJson.Contains("\"isClientWarehouse\":true", StringComparison.Ordinal));
        }

        var workflow = await context.SubcontractorClient.GetFromJsonAsync<OrderV2ForemanWorkflowResponse>(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow");
        Assert.NotNull(workflow);
        var warehouseProjection = Assert.Single(workflow.DuringObjects!, item => item.ObjectId == warehouseObjectId.ToString());
        Assert.Equal("Szafa chlodnicza", warehouseProjection.Name);
        Assert.True(warehouseProjection.IsClientWarehouse);
        Assert.Equal("Magazyn klienta", warehouseProjection.Tag);
        Assert.Equal("Do wysyłki (magazyn klienta)", warehouseProjection.StatusLabel);
    }

    [Fact]
    public async Task Subcontractor_mobile_sync_batch_accepts_client_warehouse_during_object_upsert_with_non_guid_identifier_and_keeps_visible_object_id()
    {
        using var context = await PrepareMobileSyncBatchContext();

        const string regularObjectId = "during-local-warehouse-1";
        var mutationId = "mut-workflow-client-warehouse-regular-id";
        var response = await context.SubcontractorClient.PostAsJsonAsync(
            "/api/orders-v2/mobile-sync/batch",
            new
            {
                mutations = new[]
                {
                    new
                    {
                        mutationId,
                        orderId = context.OrderId,
                        type = "workflow",
                        deviceId = "device-001",
                        createdAt = "2026-03-24T10:10:00.000Z",
                        payload = new
                        {
                            operation = "during_object_upsert",
                            syncRefId = regularObjectId,
                            duringObjectId = regularObjectId,
                            name = "Szafa chlodnicza",
                            isClientWarehouse = true,
                        },
                        baseVersion = (long?)null,
                    },
                },
            });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<OrdersV2MobileSyncBatchResponse>();
        Assert.NotNull(payload);
        var result = Assert.Single(payload.Results);
        Assert.Equal(mutationId, result.MutationId);
        Assert.Equal("applied", result.Status);
        Assert.NotNull(result.ServerVersion);
        Assert.Null(result.ErrorCode);

        await using (var scope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
            var persistedObject = await db.Set<OrderV2WarehouseDeliveryObjectEntity>()
                .AsNoTracking()
                .SingleAsync(x => x.OrderId == context.OrderId);

            Assert.Equal("Szafa chlodnicza", persistedObject.Name);
            Assert.Equal("Magazyn klienta", persistedObject.Tag);
            Assert.Equal("Do wysyłki (magazyn klienta)", persistedObject.Status);

            var history = await db.Set<OrderV2HistoryEntryEntity>()
                .AsNoTracking()
                .Where(x => x.OrderId == context.OrderId)
                .ToListAsync();

            Assert.Contains(
                history,
                entry => entry.EventType == "ForemanDuringObjectUpserted"
                         && entry.PayloadJson is not null
                         && entry.PayloadJson.Contains($"\"objectId\":\"{regularObjectId}\"", StringComparison.Ordinal)
                         && entry.PayloadJson.Contains("\"isClientWarehouse\":true", StringComparison.Ordinal)
                         && entry.PayloadJson.Contains($"\"warehouseObjectId\":\"{persistedObject.Id}\"", StringComparison.Ordinal));
        }

        var workflow = await context.SubcontractorClient.GetFromJsonAsync<OrderV2ForemanWorkflowResponse>(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow");
        Assert.NotNull(workflow);
        var warehouseProjection = Assert.Single(workflow.DuringObjects!, item => item.ObjectId == regularObjectId);
        Assert.Equal("Szafa chlodnicza", warehouseProjection.Name);
        Assert.True(warehouseProjection.IsClientWarehouse);
        Assert.Equal("Magazyn klienta", warehouseProjection.Tag);
        Assert.Equal("Do wysyłki (magazyn klienta)", warehouseProjection.StatusLabel);
        Assert.NotNull(warehouseProjection.WarehouseReceiptSeries);
        Assert.NotNull(warehouseProjection.WarehouseReceiptSlots);
    }

    [Fact]
    public async Task Foreman_can_complete_during_with_coordinator_owned_client_warehouse_object_and_deferred_cro()
    {
        using var context = await PrepareClientWarehouseDuringContext();
        await UnlockDuringForCroContext(context);

        var replaceWarehouseObjects = await context.CoordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{context.OrderId}/warehouse-delivery-objects",
            new object[]
            {
                new { name = "Krzeslo" },
            });
        Assert.Equal(HttpStatusCode.OK, replaceWarehouseObjects.StatusCode);
        var details = await replaceWarehouseObjects.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(details);
        var warehouseObject = Assert.Single(details.StageData?.DataCollection?.WarehouseDeliveryObjects ?? []);
        var objectId = warehouseObject.ObjectId.ToString();

        var frontPhoto = await UploadCompletedForemanMedia(context.SubcontractorClient, context.OrderId, "during", $"during-front-wh-{Guid.NewGuid():N}", objectId, "front");
        var leftPhoto = await UploadCompletedForemanMedia(context.SubcontractorClient, context.OrderId, "during", $"during-left-wh-{Guid.NewGuid():N}", objectId, "left");
        var rightPhoto = await UploadCompletedForemanMedia(context.SubcontractorClient, context.OrderId, "during", $"during-right-wh-{Guid.NewGuid():N}", objectId, "right");
        var backPhoto = await UploadCompletedForemanMedia(context.SubcontractorClient, context.OrderId, "during", $"during-back-wh-{Guid.NewGuid():N}", objectId, "back");

        foreach (var item in new[]
                 {
                     (ShotKey: "front", Photo: frontPhoto),
                     (ShotKey: "left", Photo: leftPhoto),
                     (ShotKey: "right", Photo: rightPhoto),
                     (ShotKey: "back", Photo: backPhoto),
                 })
        {
            var shotSubmit = await context.SubcontractorClient.PutAsJsonAsync(
                $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow/during/objects/{objectId}/shots/{item.ShotKey}",
                new
                {
                    clientPhotoId = item.Photo.ClientMediaId,
                    mediaId = item.Photo.MediaId,
                    mutationId = $"mut-shot-wh-{item.ShotKey}-{Guid.NewGuid():N}",
                });
            Assert.Equal(HttpStatusCode.OK, shotSubmit.StatusCode);
        }

        var completeDuring = await context.SubcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow/during/complete",
            CreateDuringCompleteRequest(
                [
                    new DuringObjectSnapshotPayload(
                        objectId,
                        new DuringPhotoRefPayload(frontPhoto.ClientMediaId, frontPhoto.MediaId),
                        new DuringPhotoRefPayload(leftPhoto.ClientMediaId, leftPhoto.MediaId),
                        new DuringPhotoRefPayload(rightPhoto.ClientMediaId, rightPhoto.MediaId),
                        new DuringPhotoRefPayload(backPhoto.ClientMediaId, backPhoto.MediaId))
                ],
                new
                {
                    mode = "deferred_to_coordinator",
                    quantityKg = (string?)null,
                },
                mutationId: $"mut-during-complete-wh-{Guid.NewGuid():N}"));
        Assert.Equal(HttpStatusCode.OK, completeDuring.StatusCode);

        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
        var history = await db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == context.OrderId)
            .ToListAsync();

        Assert.Contains(
            history,
            entry => entry.EventType == "ForemanDuringCompleted"
                     && entry.PayloadJson is not null
                     && entry.PayloadJson.Contains(objectId, StringComparison.Ordinal)
                     && entry.PayloadJson.Contains("\"mode\":\"deferred_to_coordinator\"", StringComparison.Ordinal));
    }

    [Fact]
    public async Task Foreman_complete_during_keeps_strict_snapshot_validation_for_unexpected_object_ids()
    {
        using var context = await PrepareClientWarehouseDuringContext();
        await UnlockDuringForCroContext(context);

        var replaceWarehouseObjects = await context.CoordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{context.OrderId}/warehouse-delivery-objects",
            new object[]
            {
                new { name = "Krzeslo" },
            });
        Assert.Equal(HttpStatusCode.OK, replaceWarehouseObjects.StatusCode);
        var details = await replaceWarehouseObjects.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(details);
        var warehouseObject = Assert.Single(details.StageData?.DataCollection?.WarehouseDeliveryObjects ?? []);
        var objectId = warehouseObject.ObjectId.ToString();

        var frontPhoto = await UploadCompletedForemanMedia(context.SubcontractorClient, context.OrderId, "during", $"during-front-strict-{Guid.NewGuid():N}", objectId, "front");
        var leftPhoto = await UploadCompletedForemanMedia(context.SubcontractorClient, context.OrderId, "during", $"during-left-strict-{Guid.NewGuid():N}", objectId, "left");
        var rightPhoto = await UploadCompletedForemanMedia(context.SubcontractorClient, context.OrderId, "during", $"during-right-strict-{Guid.NewGuid():N}", objectId, "right");
        var backPhoto = await UploadCompletedForemanMedia(context.SubcontractorClient, context.OrderId, "during", $"during-back-strict-{Guid.NewGuid():N}", objectId, "back");

        foreach (var item in new[]
                 {
                     (ShotKey: "front", Photo: frontPhoto),
                     (ShotKey: "left", Photo: leftPhoto),
                     (ShotKey: "right", Photo: rightPhoto),
                     (ShotKey: "back", Photo: backPhoto),
                 })
        {
            var shotSubmit = await context.SubcontractorClient.PutAsJsonAsync(
                $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow/during/objects/{objectId}/shots/{item.ShotKey}",
                new
                {
                    clientPhotoId = item.Photo.ClientMediaId,
                    mediaId = item.Photo.MediaId,
                    mutationId = $"mut-shot-strict-{item.ShotKey}-{Guid.NewGuid():N}",
                });
            Assert.Equal(HttpStatusCode.OK, shotSubmit.StatusCode);
        }

        var unexpectedObjectId = Guid.NewGuid().ToString();
        var completeDuring = await context.SubcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow/during/complete",
            CreateDuringCompleteRequest(
                [
                    new DuringObjectSnapshotPayload(
                        objectId,
                        new DuringPhotoRefPayload(frontPhoto.ClientMediaId, frontPhoto.MediaId),
                        new DuringPhotoRefPayload(leftPhoto.ClientMediaId, leftPhoto.MediaId),
                        new DuringPhotoRefPayload(rightPhoto.ClientMediaId, rightPhoto.MediaId),
                        new DuringPhotoRefPayload(backPhoto.ClientMediaId, backPhoto.MediaId)),
                    new DuringObjectSnapshotPayload(
                        unexpectedObjectId,
                        new DuringPhotoRefPayload(frontPhoto.ClientMediaId, frontPhoto.MediaId),
                        new DuringPhotoRefPayload(leftPhoto.ClientMediaId, leftPhoto.MediaId),
                        new DuringPhotoRefPayload(rightPhoto.ClientMediaId, rightPhoto.MediaId),
                        new DuringPhotoRefPayload(backPhoto.ClientMediaId, backPhoto.MediaId))
                ],
                new
                {
                    mode = "deferred_to_coordinator",
                    quantityKg = (string?)null,
                },
                mutationId: $"mut-during-complete-strict-{Guid.NewGuid():N}"));
        Assert.Equal(HttpStatusCode.Conflict, completeDuring.StatusCode);

        var payload = await completeDuring.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("FOREMAN_DURING_SNAPSHOT_MISMATCH", payload.Code);
    }

    [Fact]
    public async Task Subcontractor_mobile_sync_batch_keeps_legacy_issue_alias_compatible_for_workflow_mutations()
    {
        using var context = await PrepareMobileSyncBatchContext();

        var mutationId = "mut-legacy-issue-alias-1";
        var response = await context.SubcontractorClient.PostAsJsonAsync(
            "/api/orders-v2/mobile-sync/batch",
            new
            {
                mutations = new[]
                {
                    new
                    {
                        mutationId,
                        orderId = context.OrderId,
                        type = "issue",
                        deviceId = "device-001",
                        createdAt = "2026-03-24T10:12:00.000Z",
                        payload = new
                        {
                            operation = "before_submitted",
                            syncRefId = "legacy-before-1",
                        },
                        baseVersion = (long?)null,
                    },
                },
            });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<OrdersV2MobileSyncBatchResponse>();
        Assert.NotNull(payload);
        var result = Assert.Single(payload.Results);
        Assert.Equal(mutationId, result.MutationId);
        Assert.Equal("applied", result.Status);
        Assert.NotNull(result.ServerVersion);
        Assert.Null(result.ErrorCode);

        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
        var history = await db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == context.OrderId && x.EventType == "ForemanMobileSyncMutationApplied")
            .ToListAsync();

        Assert.Contains(
            history,
            entry => entry.PayloadJson is not null
                     && entry.PayloadJson.Contains($"\"mutationId\":\"{mutationId}\"", StringComparison.Ordinal)
                     && entry.PayloadJson.Contains("\"type\":\"workflow\"", StringComparison.Ordinal)
                     && entry.PayloadJson.Contains("\"operation\":\"before_submitted\"", StringComparison.Ordinal));
    }

    private async Task<PreparedMobileSyncBatchContext> PrepareMobileSyncBatchContext(bool collectGasForCro = false)
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        var subcontractorToken = await Login(seeded.SubcontractorLogin, "HASLO5");
        var specialistClient = CreateAuthedClient(specialistToken);
        var coordinatorClient = CreateAuthedClient(coordinatorToken);
        var subcontractorClient = CreateAuthedClient(subcontractorToken);

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Poznan, ul. Sync 11",
            sapNumber = $"SAP-FOREMAN-SYNC-{Guid.NewGuid():N}"[..24],
            executionDate = "2026-03-24",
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

        var workerResponse = await coordinatorClient.PostAsJsonAsync("/api/orders-v2/workers", new
        {
            firstName = "Jan",
            lastName = "Monter",
            phone = "+48 700 331 560",
            email = $"foreman_sync_worker_validation_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, workerResponse.StatusCode);
        var worker = await workerResponse.Content.ReadFromJsonAsync<OrderV2WorkerCreateResponse>();
        Assert.NotNull(worker);

        var updateCoordinatorDataCollection = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji",
            new
            {
                estimatedAmount = "2450",
                collectGasForCro,
                foremanWorkerId = worker.WorkerId,
                workerIds = new[] { worker.WorkerId },
            });
        Assert.Equal(HttpStatusCode.OK, updateCoordinatorDataCollection.StatusCode);

        var assign = await coordinatorClient.PostAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/subcontractor-assignment", new
        {
            subcontractorId = seeded.SubcontractorId,
        });
        Assert.Equal(HttpStatusCode.OK, assign.StatusCode);

        var createOwnWorker = await subcontractorClient.PostAsJsonAsync("/api/orders-v2/subcontractor/workers", new
        {
            firstName = "Pod",
            lastName = "Monter",
            phone = "+48 700 377 560",
            email = $"sub_sync_worker_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, createOwnWorker.StatusCode);
        var ownWorker = await createOwnWorker.Content.ReadFromJsonAsync<OrderV2WorkerResponse>();
        Assert.NotNull(ownWorker);

        var completeCrew = await subcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/subcontractor-assignment/complete",
            new
            {
                foremanWorkerId = ownWorker.WorkerId,
                workerIds = new[] { ownWorker.WorkerId },
            });
        Assert.Equal(HttpStatusCode.OK, completeCrew.StatusCode);

        var startExecution = await coordinatorClient.PostAsync(
            $"/api/orders-v2/orders/{created.OrderId}/transitions/StartExecution",
            content: null);
        Assert.Equal(HttpStatusCode.OK, startExecution.StatusCode);

        return new PreparedMobileSyncBatchContext(created.OrderId, ownWorker.WorkerId, specialistClient, coordinatorClient, subcontractorClient);
    }

    private static async Task UnlockDuringForCroContext(PreparedMobileSyncBatchContext context)
    {
        var beforePhotos = new[]
        {
            await UploadCompletedForemanMedia(context.SubcontractorClient, context.OrderId, "before", $"before-cro-unlock-1-{Guid.NewGuid():N}"),
            await UploadCompletedForemanMedia(context.SubcontractorClient, context.OrderId, "before", $"before-cro-unlock-2-{Guid.NewGuid():N}"),
            await UploadCompletedForemanMedia(context.SubcontractorClient, context.OrderId, "before", $"before-cro-unlock-3-{Guid.NewGuid():N}"),
        };

        var beforeSubmit = await context.SubcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow/before/submit",
            CreateBeforeSubmitRequest(beforePhotos, mutationId: $"mut-before-submit-cro-unlock-{Guid.NewGuid():N}"));
        Assert.Equal(HttpStatusCode.OK, beforeSubmit.StatusCode);

        var approveBefore = await context.CoordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow/before/decision",
            new
            {
                decision = "approved",
                note = "Koordynator odblokowuje krok W_TRAKCIE dla testu czesciowego CRO",
                mutationId = $"mut-before-approved-cro-unlock-{Guid.NewGuid():N}",
            });
        Assert.Equal(HttpStatusCode.OK, approveBefore.StatusCode);
    }

    private sealed class PreparedMobileSyncBatchContext(
        Guid orderId,
        Guid workerId,
        HttpClient specialistClient,
        HttpClient coordinatorClient,
        HttpClient subcontractorClient,
        HttpClient? outsiderSubcontractorClient = null) : IDisposable
    {
        public Guid OrderId { get; } = orderId;
        public Guid WorkerId { get; } = workerId;
        public HttpClient SpecialistClient { get; } = specialistClient;
        public HttpClient CoordinatorClient { get; } = coordinatorClient;
        public HttpClient SubcontractorClient { get; } = subcontractorClient;
        public HttpClient? OutsiderSubcontractorClient { get; } = outsiderSubcontractorClient;

        public void Dispose()
        {
            SpecialistClient.Dispose();
            CoordinatorClient.Dispose();
            SubcontractorClient.Dispose();
            OutsiderSubcontractorClient?.Dispose();
        }
    }

    private async Task<PreparedMobileSyncBatchContext> PrepareClientWarehouseDuringContext()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        var subcontractorToken = await Login(seeded.SubcontractorLogin, "HASLO5");
        var outsiderSubcontractorToken = await Login(seeded.OutsiderSubcontractorLogin, "HASLO9");
        var specialistClient = CreateAuthedClient(specialistToken);
        var coordinatorClient = CreateAuthedClient(coordinatorToken);
        var subcontractorClient = CreateAuthedClient(subcontractorToken);
        var outsiderSubcontractorClient = CreateAuthedClient(outsiderSubcontractorToken);

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Poznan, ul. Warehouse 12",
            sapNumber = $"SAP-WH-{Guid.NewGuid():N}"[..16],
            executionDate = "2026-03-23",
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

        var workerResponse = await coordinatorClient.PostAsJsonAsync("/api/orders-v2/workers", new
        {
            firstName = "Jan",
            lastName = "Monter",
            phone = "+48 700 331 561",
            email = $"foreman_warehouse_worker_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, workerResponse.StatusCode);
        var worker = await workerResponse.Content.ReadFromJsonAsync<OrderV2WorkerCreateResponse>();
        Assert.NotNull(worker);

        var updateCoordinatorDataCollection = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji",
            new
            {
                estimatedAmount = "2450",
                foremanWorkerId = worker.WorkerId,
                workerIds = new[] { worker.WorkerId },
            });
        Assert.Equal(HttpStatusCode.OK, updateCoordinatorDataCollection.StatusCode);

        var assign = await coordinatorClient.PostAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/subcontractor-assignment", new
        {
            subcontractorId = seeded.SubcontractorId,
        });
        Assert.Equal(HttpStatusCode.OK, assign.StatusCode);

        var createOwnWorker = await subcontractorClient.PostAsJsonAsync("/api/orders-v2/subcontractor/workers", new
        {
            firstName = "Pod",
            lastName = "Monter",
            phone = "+48 700 377 561",
            email = $"sub_warehouse_worker_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, createOwnWorker.StatusCode);
        var ownWorker = await createOwnWorker.Content.ReadFromJsonAsync<OrderV2WorkerResponse>();
        Assert.NotNull(ownWorker);

        var completeCrew = await subcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/subcontractor-assignment/complete",
            new
            {
                foremanWorkerId = ownWorker.WorkerId,
                workerIds = new[] { ownWorker.WorkerId },
            });
        Assert.Equal(HttpStatusCode.OK, completeCrew.StatusCode);

        var startExecution = await coordinatorClient.PostAsync(
            $"/api/orders-v2/orders/{created.OrderId}/transitions/StartExecution",
            content: null);
        Assert.Equal(HttpStatusCode.OK, startExecution.StatusCode);

        return new PreparedMobileSyncBatchContext(
            created.OrderId,
            ownWorker.WorkerId,
            specialistClient,
            coordinatorClient,
            subcontractorClient,
            outsiderSubcontractorClient);
    }
}
