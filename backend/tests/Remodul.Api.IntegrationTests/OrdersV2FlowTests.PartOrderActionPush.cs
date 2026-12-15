using System.Net;
using System.Net.Http.Json;
using Remodul.Notifications.Infrastructure;

namespace Remodul.Api.IntegrationTests;

public sealed partial class OrdersV2FlowTests
{
    [Fact]
    public async Task Foreman_and_partner_review_action_pushes_follow_before_workflow_actions()
    {
        await ResetTestState();
        ResetWebPushAttempts();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        using var specialistSession = await LoginSession(seeded.SpecialistLogin, "HASLO2");
        using var coordinatorSession = await LoginSession(seeded.CoordinatorLogin, "HASLO4");
        using var partnerSession = await LoginSession(seeded.PartnerLogin, "HASLO-PARTNER");
        using var workerSession = await LoginSession(seeded.WorkerLogin, "HASLO6");

        await RegisterAndClaimPushSubscription(
            workerSession,
            "install-foreman-before-actions",
            "https://push.example.test/subscriptions/foreman-before-actions",
            ["orders_foreman_actions"]);
        await RegisterAndClaimPushSubscription(
            partnerSession,
            "install-partner-before-actions",
            "https://push.example.test/subscriptions/partner-before-actions",
            ["orders_partner_actions"]);

        var workerId = await ReadWorkerIdForLogin(seeded.WorkerLogin);
        var approvedOrderId = await CreateOrderAssignedToWorkerBeforeExecution(
            seeded,
            specialistSession.Client,
            coordinatorSession.Client,
            workerId);

        ResetWebPushAttempts();
        var startExecution = await coordinatorSession.Client.PostAsync(
            $"/api/orders-v2/orders/{approvedOrderId}/transitions/StartExecution",
            content: null);
        Assert.Equal(HttpStatusCode.OK, startExecution.StatusCode);
        AssertOrderActionPush(
            GetWebPushAttempts(),
            "https://push.example.test/subscriptions/foreman-before-actions",
            "orders_foreman_actions",
            "ForemanNewOrder",
            approvedOrderId,
            $"/tasks/{approvedOrderId}");

        await SubmitWorkerBeforeStep(workerSession.Client, approvedOrderId, "approved");
        AssertOrderActionPush(
            GetWebPushAttempts(),
            "https://push.example.test/subscriptions/partner-before-actions",
            "orders_partner_actions",
            "PartnerBeforeReviewPending",
            approvedOrderId,
            $"/tasks/{approvedOrderId}/review/before",
            "before");

        ResetWebPushAttempts();
        var approveBefore = await partnerSession.Client.PostAsJsonAsync(
            $"/api/orders-v2/orders/{approvedOrderId}/foreman-workflow/before/decision",
            new
            {
                decision = "approved",
                note = string.Empty,
                mutationId = $"approve-before-push-{Guid.NewGuid():N}",
            });
        Assert.Equal(HttpStatusCode.OK, approveBefore.StatusCode);
        AssertOrderActionPush(
            GetWebPushAttempts(),
            "https://push.example.test/subscriptions/foreman-before-actions",
            "orders_foreman_actions",
            "ForemanBeforeApproved",
            approvedOrderId,
            $"/tasks/{approvedOrderId}/workflow/during",
            "before");

        ResetWebPushAttempts();
        var duplicateApproveBefore = await partnerSession.Client.PostAsJsonAsync(
            $"/api/orders-v2/orders/{approvedOrderId}/foreman-workflow/before/decision",
            new
            {
                decision = "approved",
                note = string.Empty,
                mutationId = $"approve-before-push-duplicate-{Guid.NewGuid():N}",
            });
        Assert.Equal(HttpStatusCode.OK, duplicateApproveBefore.StatusCode);
        Assert.Empty(GetWebPushAttempts());

        var rejectedOrderId = await CreateOrderAssignedToWorkerBeforeExecution(
            seeded,
            specialistSession.Client,
            coordinatorSession.Client,
            workerId);
        var startRejectedOrder = await coordinatorSession.Client.PostAsync(
            $"/api/orders-v2/orders/{rejectedOrderId}/transitions/StartExecution",
            content: null);
        Assert.Equal(HttpStatusCode.OK, startRejectedOrder.StatusCode);
        await SubmitWorkerBeforeStep(workerSession.Client, rejectedOrderId, "rejected");

        ResetWebPushAttempts();
        var rejectBefore = await partnerSession.Client.PostAsJsonAsync(
            $"/api/orders-v2/orders/{rejectedOrderId}/foreman-workflow/before/decision",
            new
            {
                decision = "rejected",
                note = "Popraw komplet zdjec przed rozpoczeciem.",
                mutationId = $"reject-before-push-{Guid.NewGuid():N}",
            });
        Assert.Equal(HttpStatusCode.OK, rejectBefore.StatusCode);
        AssertOrderActionPush(
            GetWebPushAttempts(),
            "https://push.example.test/subscriptions/foreman-before-actions",
            "orders_foreman_actions",
            "ForemanBeforeRejected",
            rejectedOrderId,
            $"/tasks/{rejectedOrderId}/workflow/start-work",
            "before");
    }

    [Fact]
    public async Task Foreman_and_partner_review_action_pushes_follow_after_workflow_actions()
    {
        await ResetTestState();
        ResetWebPushAttempts();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        using var specialistSession = await LoginSession(seeded.SpecialistLogin, "HASLO2");
        using var coordinatorSession = await LoginSession(seeded.CoordinatorLogin, "HASLO4");
        using var partnerSession = await LoginSession(seeded.PartnerLogin, "HASLO-PARTNER");
        using var workerSession = await LoginSession(seeded.WorkerLogin, "HASLO6");

        await RegisterAndClaimPushSubscription(
            workerSession,
            "install-foreman-after-actions",
            "https://push.example.test/subscriptions/foreman-after-actions",
            ["orders_foreman_actions"]);
        await RegisterAndClaimPushSubscription(
            partnerSession,
            "install-partner-after-actions",
            "https://push.example.test/subscriptions/partner-after-actions",
            ["orders_partner_actions"]);

        var workerId = await ReadWorkerIdForLogin(seeded.WorkerLogin);
        var approvedOrderId = await CreateOrderReadyForWorkerAfterSubmit(
            seeded,
            specialistSession.Client,
            coordinatorSession.Client,
            workerSession.Client,
            workerId,
            "approved");

        AssertOrderActionPush(
            GetWebPushAttempts(),
            "https://push.example.test/subscriptions/partner-after-actions",
            "orders_partner_actions",
            "PartnerAfterReviewPending",
            approvedOrderId,
            $"/tasks/{approvedOrderId}/review/after",
            "after");

        ResetWebPushAttempts();
        var approveAfter = await partnerSession.Client.PostAsJsonAsync(
            $"/api/orders-v2/orders/{approvedOrderId}/foreman-workflow/after/decision",
            new
            {
                decision = "approved",
                note = string.Empty,
                mutationId = $"approve-after-push-{Guid.NewGuid():N}",
            });
        Assert.Equal(HttpStatusCode.OK, approveAfter.StatusCode);
        AssertOrderActionPush(
            GetWebPushAttempts(),
            "https://push.example.test/subscriptions/foreman-after-actions",
            "orders_foreman_actions",
            "ForemanAfterApproved",
            approvedOrderId,
            $"/tasks/{approvedOrderId}/workflow/after/finalize",
            "after");

        var rejectedOrderId = await CreateOrderReadyForWorkerAfterSubmit(
            seeded,
            specialistSession.Client,
            coordinatorSession.Client,
            workerSession.Client,
            workerId,
            "rejected");

        ResetWebPushAttempts();
        var rejectAfter = await partnerSession.Client.PostAsJsonAsync(
            $"/api/orders-v2/orders/{rejectedOrderId}/foreman-workflow/after/decision",
            new
            {
                decision = "rejected",
                note = "Uzupelnij zdjecia po zakonczeniu prac.",
                mutationId = $"reject-after-push-{Guid.NewGuid():N}",
            });
        Assert.Equal(HttpStatusCode.OK, rejectAfter.StatusCode);
        AssertOrderActionPush(
            GetWebPushAttempts(),
            "https://push.example.test/subscriptions/foreman-after-actions",
            "orders_foreman_actions",
            "ForemanAfterRejected",
            rejectedOrderId,
            $"/tasks/{rejectedOrderId}/workflow/after",
            "after");
    }

    [Fact]
    public async Task Modernization_protocol_action_pushes_partner_to_sign_notification()
    {
        await ResetTestState();
        ResetWebPushAttempts();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 2, leadTimeDays: 7);

        using var specialistSession = await LoginSession(seeded.SpecialistLogin, "HASLO2");
        using var coordinatorSession = await LoginSession(seeded.CoordinatorLogin, "HASLO4");
        using var partnerSession = await LoginSession(seeded.PartnerLogin, "HASLO-PARTNER");

        await RegisterAndClaimPushSubscription(
            partnerSession,
            "install-partner-work-documentation-actions",
            "https://push.example.test/subscriptions/partner-work-documentation-actions",
            ["orders_partner_actions"]);
        await RegisterAndClaimPushSubscription(
            coordinatorSession,
            "install-coordinator-work-documentation-actions",
            "https://push.example.test/subscriptions/coordinator-work-documentation-actions",
            ["orders_coordinator_alerts"]);

        var orderId = await CreatePartnerExecutionOrder(
            seeded,
            specialistSession.Client,
            coordinatorSession.Client,
            "Warszawa, ul. Push WorkDocumentation 77",
            $"SAP-PUSH-WORK_DOCUMENTATION-{Guid.NewGuid():N}"[..20]);

        ResetWebPushAttempts();
        await ApproveFinalGeneratedWorkDocumentationForSigning(coordinatorSession.Client, orderId);
        var generateProtocol = await coordinatorSession.Client.PostAsync($"/api/orders-v2/orders/{orderId}/modernization-protocol/generate", content: null);
        Assert.Equal(HttpStatusCode.OK, generateProtocol.StatusCode);

        AssertOrderActionPush(
            GetWebPushAttempts(),
            "https://push.example.test/subscriptions/partner-work-documentation-actions",
            "orders_partner_actions",
            "PartnerProtocolToSignPending",
            orderId,
            $"/tasks/{orderId}",
            "modernization_protocol");
    }

    [Fact]
    public async Task Warehouseman_action_pushes_cover_assignment_receipt_ready_and_task_ready_to_complete()
    {
        await ResetTestState();
        ResetWebPushAttempts();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        using var specialistSession = await LoginSession(seeded.SpecialistLogin, "HASLO2");
        using var coordinatorSession = await LoginSession(seeded.CoordinatorLogin, "HASLO4");
        using var partnerSession = await LoginSession(seeded.PartnerLogin, "HASLO-PARTNER");
        var warehouseman = await CreateWarehouseman(specialistSession.Client, "warehouseman_push_actions");
        using var warehousemanSession = await LoginSession(warehouseman.Email, warehouseman.GeneratedPassword);

        await RegisterAndClaimPushSubscription(
            warehousemanSession,
            "install-warehouseman-actions",
            "https://push.example.test/subscriptions/warehouseman-actions",
            ["orders_warehouseman_actions"]);

        var warehouseOrder = await CreateWarehousemanScopedOrder(
            seeded,
            specialistSession.Client,
            coordinatorSession.Client,
            warehouseman.WarehousemanId,
            "Warszawa, ul. Magazyn Push 10",
            $"SAP-PUSH-WH-{Guid.NewGuid():N}"[..20],
            "2026-03-26",
            markReady: true,
            warehouseObjects: ["Regał przyjęcia"]);
        AssertOrderActionPush(
            GetWebPushAttempts(),
            "https://push.example.test/subscriptions/warehouseman-actions",
            "orders_warehouseman_actions",
            "WarehousemanTaskAssigned",
            warehouseOrder.OrderId,
            $"/tasks/{warehouseOrder.OrderId}");

        await SetOrderBusinessStatus(warehouseOrder.OrderId, "WRealizacji");
        var objectId = await ReadFirstWarehouseObjectId(warehouseOrder.OrderId);
        var seedPendingAfter = await _fixture.Client.PostAsync(
            $"/api/test/orders-v2/orders/{warehouseOrder.OrderId}/seed-deferred-foreman-cro-work-documentation",
            content: null);
        Assert.Equal(HttpStatusCode.NoContent, seedPendingAfter.StatusCode);
        await SeedForemanDuringShots(warehouseOrder.OrderId, objectId, "front", "left", "right", "back");

        ResetWebPushAttempts();
        var approveAfter = await partnerSession.Client.PostAsJsonAsync(
            $"/api/orders-v2/orders/{warehouseOrder.OrderId}/foreman-workflow/after/decision",
            new
            {
                decision = "approved",
                note = string.Empty,
                mutationId = $"approve-after-warehouseman-push-{Guid.NewGuid():N}",
            });
        Assert.Equal(HttpStatusCode.OK, approveAfter.StatusCode);
        AssertOrderActionPush(
            GetWebPushAttempts(),
            "https://push.example.test/subscriptions/warehouseman-actions",
            "orders_warehouseman_actions",
            "WarehousemanReceiptReady",
            warehouseOrder.OrderId,
            $"/tasks/{warehouseOrder.OrderId}/objects/{objectId}",
            "warehouse_receipt",
            objectId.ToString("D"));

        ResetWebPushAttempts();
        foreach (var slotKey in new[] { "front", "left", "right", "back", "nameplate" })
        {
            await UploadWarehousemanReceiptSlot(
                warehousemanSession.Client,
                warehouseOrder.OrderId,
                objectId,
                slotKey,
                [0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10]);
        }

        AssertOrderActionPush(
            GetWebPushAttempts(),
            "https://push.example.test/subscriptions/warehouseman-actions",
            "orders_warehouseman_actions",
            "WarehousemanTaskReadyToComplete",
            warehouseOrder.OrderId,
            $"/tasks/{warehouseOrder.OrderId}/warehouseman-completed");
    }

    private async Task SubmitWorkerBeforeStep(HttpClient workerClient, Guid orderId, string suffix)
    {
        ResetWebPushAttempts();
        var beforePhotos = new[]
        {
            await UploadCompletedForemanMedia(workerClient, orderId, "before", $"before-push-{suffix}-001", tagKind: "preset", tagValue: "wejscie"),
            await UploadCompletedForemanMedia(workerClient, orderId, "before", $"before-push-{suffix}-002", tagKind: "preset", tagValue: "sala"),
            await UploadCompletedForemanMedia(workerClient, orderId, "before", $"before-push-{suffix}-003", tagKind: "preset", tagValue: "otoczenie"),
        };

        ResetWebPushAttempts();
        var beforeSubmit = await workerClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/foreman-workflow/before/submit",
            CreateBeforeSubmitRequest(beforePhotos, mutationId: $"before-submit-push-{suffix}-{Guid.NewGuid():N}"));
        Assert.Equal(HttpStatusCode.OK, beforeSubmit.StatusCode);
    }

    private async Task<Guid> CreateOrderReadyForWorkerAfterSubmit(
        SeededOrdersV2Fixture seeded,
        HttpClient specialistClient,
        HttpClient coordinatorClient,
        HttpClient workerClient,
        Guid workerId,
        string suffix)
    {
        var orderId = await CreateOrderAssignedToWorkerBeforeExecution(seeded, specialistClient, coordinatorClient, workerId);

        var startExecution = await coordinatorClient.PostAsync(
            $"/api/orders-v2/orders/{orderId}/transitions/StartExecution",
            content: null);
        Assert.Equal(HttpStatusCode.OK, startExecution.StatusCode);
        await SubmitWorkerBeforeStep(workerClient, orderId, $"after-{suffix}");

        var approveBefore = await coordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/foreman-workflow/before/decision",
            new
            {
                decision = "approved",
                note = string.Empty,
                mutationId = $"approve-before-after-push-{suffix}-{Guid.NewGuid():N}",
            });
        Assert.Equal(HttpStatusCode.OK, approveBefore.StatusCode);

        var objectId = $"obj-after-push-{suffix}";
        var objectCreate = await workerClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/foreman-workflow/during/objects",
            new
            {
                objectId,
                name = "Agregat po demontazu",
                mutationId = $"during-object-after-push-{suffix}-{Guid.NewGuid():N}",
            });
        Assert.Equal(HttpStatusCode.OK, objectCreate.StatusCode);

        var frontPhoto = await UploadCompletedForemanMedia(workerClient, orderId, "during", $"during-front-push-{suffix}", objectId, "front");
        var leftPhoto = await UploadCompletedForemanMedia(workerClient, orderId, "during", $"during-left-push-{suffix}", objectId, "left");
        var rightPhoto = await UploadCompletedForemanMedia(workerClient, orderId, "during", $"during-right-push-{suffix}", objectId, "right");
        var backPhoto = await UploadCompletedForemanMedia(workerClient, orderId, "during", $"during-back-push-{suffix}", objectId, "back");

        foreach (var item in new[]
                 {
                     (ShotKey: "front", Photo: frontPhoto),
                     (ShotKey: "left", Photo: leftPhoto),
                     (ShotKey: "right", Photo: rightPhoto),
                     (ShotKey: "back", Photo: backPhoto),
                 })
        {
            var shotSubmit = await workerClient.PutAsJsonAsync(
                $"/api/orders-v2/orders/{orderId}/foreman-workflow/during/objects/{objectId}/shots/{item.ShotKey}",
                new
                {
                    clientPhotoId = item.Photo.ClientMediaId,
                    mediaId = item.Photo.MediaId,
                    mutationId = $"during-{item.ShotKey}-after-push-{suffix}-{Guid.NewGuid():N}",
                });
            Assert.Equal(HttpStatusCode.OK, shotSubmit.StatusCode);
        }

        var completeDuring = await workerClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/foreman-workflow/during/complete",
            CreateDuringCompleteRequest(
                [
                    new DuringObjectSnapshotPayload(
                        objectId,
                        new DuringPhotoRefPayload(frontPhoto.ClientMediaId, frontPhoto.MediaId),
                        new DuringPhotoRefPayload(leftPhoto.ClientMediaId, leftPhoto.MediaId),
                        new DuringPhotoRefPayload(rightPhoto.ClientMediaId, rightPhoto.MediaId),
                        new DuringPhotoRefPayload(backPhoto.ClientMediaId, backPhoto.MediaId))
                ],
                mutationId: $"during-complete-after-push-{suffix}-{Guid.NewGuid():N}"));
        Assert.Equal(HttpStatusCode.OK, completeDuring.StatusCode);

        var afterPhotos = new[]
        {
            await UploadCompletedForemanMedia(workerClient, orderId, "after", $"after-push-{suffix}-001"),
            await UploadCompletedForemanMedia(workerClient, orderId, "after", $"after-push-{suffix}-002"),
        };

        ResetWebPushAttempts();
        var afterSubmit = await workerClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/foreman-workflow/after/submit",
            CreateAfterSubmitRequest(afterPhotos, mutationId: $"after-submit-push-{suffix}-{Guid.NewGuid():N}"));
        Assert.Equal(HttpStatusCode.OK, afterSubmit.StatusCode);

        return orderId;
    }

    private static void AssertOrderActionPush(
        IReadOnlyList<InMemoryWebPushAttempt> attempts,
        string endpoint,
        string channel,
        string eventKind,
        Guid orderId,
        string url,
        string? flow = null,
        string? objectId = null)
    {
        var attempt = Assert.Single(attempts);
        Assert.Equal(endpoint, attempt.Endpoint);
        Assert.Equal("Otworz Remodul, aby zobaczyc szczegoly.", attempt.Body);
        Assert.Equal(url, attempt.Url);
        Assert.Equal($"order-{orderId:D}-{channel}-{eventKind}", attempt.Tag);
        Assert.Equal("order_action_required", attempt.Data["kind"]);
        Assert.Equal(channel, attempt.Data["channel"]);
        Assert.Equal(eventKind, attempt.Data["eventKind"]);
        Assert.Equal(orderId.ToString("D"), attempt.Data["orderId"]);
        Assert.True(attempt.Data.ContainsKey("version"));

        if (flow is null)
            Assert.False(attempt.Data.ContainsKey("flow"));
        else
            Assert.Equal(flow, attempt.Data["flow"]);

        if (objectId is null)
            Assert.False(attempt.Data.ContainsKey("objectId"));
        else
            Assert.Equal(objectId, attempt.Data["objectId"]);

        Assert.DoesNotContain("SAP-", attempt.Title, StringComparison.Ordinal);
        Assert.DoesNotContain("SAP-", attempt.Body, StringComparison.Ordinal);
        Assert.DoesNotContain("ul.", attempt.Title, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("ul.", attempt.Body, StringComparison.OrdinalIgnoreCase);
    }
}
