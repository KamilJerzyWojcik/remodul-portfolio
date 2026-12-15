using System.Net;
using System.Net.Http.Json;

namespace Remodul.Api.IntegrationTests;

public sealed partial class OrdersV2FlowTests
{
    [Fact]
    public async Task Foreman_and_order_details_expose_partner_contact_for_quick_context()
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
            "Warszawa, ul. Kontaktowa 21",
            "SAP-PARTNER-CONTACT");

        var assignSubcontractor = await coordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/subcontractor-assignment",
            new
            {
                subcontractorId = seeded.SubcontractorId,
            });
        Assert.Equal(HttpStatusCode.OK, assignSubcontractor.StatusCode);

        var list = await foremanClient.GetFromJsonAsync<List<OrderV2ListItemResponse>>("/api/orders-v2/orders");
        Assert.NotNull(list);

        var listRow = Assert.Single(list, x => x.OrderId == orderId);
        Assert.NotNull(listRow.PartnerContact);
        Assert.Equal("Anna Partner", listRow.PartnerContact.FullName);
        Assert.Equal("+48 700 300 201", listRow.PartnerContact.Phone);
        Assert.Null(listRow.PartnerContact.Email);

        var workflow = await foremanClient.GetFromJsonAsync<OrderV2ForemanWorkflowResponse>($"/api/orders-v2/orders/{orderId}/foreman-workflow");
        Assert.NotNull(workflow);
        Assert.NotNull(workflow.PartnerContact);
        Assert.Equal("Anna Partner", workflow.PartnerContact.FullName);
        Assert.Equal("+48 700 300 201", workflow.PartnerContact.Phone);
        Assert.Null(workflow.PartnerContact.Email);

        var details = await foremanClient.GetFromJsonAsync<OrderV2StateResponse>($"/api/orders-v2/orders/{orderId}");
        Assert.NotNull(details);
        Assert.NotNull(details.PartnerContact);
        Assert.Equal("Anna Partner", details.PartnerContact.FullName);
        Assert.Equal("+48 700 300 201", details.PartnerContact.Phone);
        Assert.Null(details.PartnerContact.Email);
    }

    [Fact]
    public async Task Partner_list_splits_active_and_archived_orders_without_before_action()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        var partnerToken = await Login(seeded.PartnerLogin, "HASLO-PARTNER");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);
        using var partnerClient = CreateAuthedClient(partnerToken);

        await EnsureActiveContract(seeded, templateDayOfWeek: 2, leadTimeDays: 7);

        var activeOrderId = await CreatePartnerExecutionOrder(
            seeded,
            specialistClient,
            coordinatorClient,
            "Warszawa, ul. Aktywna 10",
            "SAP-PARTNER-ACTIVE");
        var archivedOrderId = await CreatePartnerExecutionOrder(
            seeded,
            specialistClient,
            coordinatorClient,
            "Warszawa, ul. Archiwalna 11",
            "SAP-PARTNER-ARCHIVE",
            finalizeForSettlement: true,
            partnerClient: partnerClient);

        var closeOrder = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{archivedOrderId}/transitions/CloseOrder", content: null);
        Assert.Equal(HttpStatusCode.OK, closeOrder.StatusCode);

        var rows = await partnerClient.GetFromJsonAsync<List<PartnerMobileListItemResponse>>("/api/orders-v2/orders");
        Assert.NotNull(rows);

        var active = Assert.Single(rows, x => x.OrderId == activeOrderId);
        Assert.Equal("active", active.ListKind);
        Assert.False(active.RequiresBeforeDecision);
        Assert.Equal("OCZEKUJE_AKCEPTACJI_KOORDYNATORA", active.ForemanWorkflowStatus);

        var archived = Assert.Single(rows, x => x.OrderId == archivedOrderId);
        Assert.Equal("archived", archived.ListKind);
        Assert.False(archived.RequiresBeforeDecision);
        Assert.Equal("Zamkniete", archived.BusinessStatus);
    }

    [Fact]
    public async Task Partner_can_open_pending_before_review_and_approve_own_order()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        var partnerToken = await Login(seeded.PartnerLogin, "HASLO-PARTNER");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);
        using var partnerClient = CreateAuthedClient(partnerToken);

        await EnsureActiveContract(seeded, templateDayOfWeek: 2, leadTimeDays: 7);

        var orderId = await CreatePartnerExecutionOrder(
            seeded,
            specialistClient,
            coordinatorClient,
            "Warszawa, ul. Dokumentacja pracowa 12",
            "SAP-PARTNER-DETAIL");

        var partnerView = await partnerClient.GetFromJsonAsync<PartnerOrderViewResponse>($"/api/orders-v2/orders/{orderId}/partner-view");
        Assert.NotNull(partnerView);
        Assert.Equal(orderId, partnerView.OrderId);
        Assert.Equal("Warszawa, ul. Dokumentacja pracowa 12", partnerView.Location);
        Assert.NotNull(partnerView.ForemanContact);
        Assert.False(string.IsNullOrWhiteSpace(partnerView.ForemanContact.Phone));
        Assert.False(string.IsNullOrWhiteSpace(partnerView.WorkDocumentation.DownloadUrl));
        Assert.False(string.IsNullOrWhiteSpace(partnerView.WorkDocumentation.Fingerprint));
        Assert.True(partnerView.WorkDocumentation.IsAvailable);
        Assert.NotEmpty(partnerView.BeforePhotos);
        Assert.False(string.IsNullOrWhiteSpace(partnerView.BeforePhotos[0].PrimaryTag));
        Assert.Equal("pending", partnerView.BeforePartnerConfirmation.Status);
        Assert.Contains("approve_before", partnerView.AvailableActions);
        Assert.Contains("reject_before", partnerView.AvailableActions);

        var approve = await partnerClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/foreman-workflow/before/decision",
            new
            {
                decision = "approved",
                note = "Partner potwierdza stan poczatkowy",
            });
        Assert.Equal(HttpStatusCode.OK, approve.StatusCode);

        var updatedView = await partnerClient.GetFromJsonAsync<PartnerOrderViewResponse>($"/api/orders-v2/orders/{orderId}/partner-view");
        Assert.NotNull(updatedView);
        Assert.Equal("confirmed", updatedView.BeforePartnerConfirmation.Status);
        Assert.True(updatedView.WorkDocumentation.IsAvailable);
        Assert.NotEmpty(updatedView.BeforePhotos);
        Assert.DoesNotContain("approve_before", updatedView.AvailableActions);
        Assert.DoesNotContain("reject_before", updatedView.AvailableActions);
    }

    [Fact]
    public async Task Partner_before_rejection_requires_note_and_keeps_coordinator_fallback()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        var partnerToken = await Login(seeded.PartnerLogin, "HASLO-PARTNER");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);
        using var partnerClient = CreateAuthedClient(partnerToken);

        await EnsureActiveContract(seeded, templateDayOfWeek: 2, leadTimeDays: 7);

        var orderId = await CreatePartnerExecutionOrder(
            seeded,
            specialistClient,
            coordinatorClient,
            "Warszawa, ul. Partner Reject 14",
            "SAP-PARTNER-K1-REJECT");

        var rejectWithoutNote = await partnerClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/foreman-workflow/before/decision",
            new
            {
                decision = "rejected",
                note = "",
            });
        Assert.Equal(HttpStatusCode.BadRequest, rejectWithoutNote.StatusCode);

        var reject = await partnerClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/foreman-workflow/before/decision",
            new
            {
                decision = "rejected",
                note = "Brakuje ujecia dojscia do miejsca prac",
            });
        Assert.Equal(HttpStatusCode.OK, reject.StatusCode);

        var rejectedView = await partnerClient.GetFromJsonAsync<PartnerOrderViewResponse>($"/api/orders-v2/orders/{orderId}/partner-view");
        Assert.NotNull(rejectedView);
        Assert.Equal("rejected", rejectedView.BeforePartnerConfirmation.Status);
        Assert.Equal("Brakuje ujecia dojscia do miejsca prac", rejectedView.BeforePartnerConfirmation.Note);
        Assert.DoesNotContain("approve_before", rejectedView.AvailableActions);
        Assert.DoesNotContain("reject_before", rejectedView.AvailableActions);

        var fallbackOrderId = await CreatePartnerExecutionOrder(
            seeded,
            specialistClient,
            coordinatorClient,
            "Warszawa, ul. Coordinator Fallback 15",
            "SAP-PARTNER-K1-FALLBACK");

        var coordinatorApprove = await coordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{fallbackOrderId}/foreman-workflow/before/decision",
            new
            {
                decision = "approved",
                note = "Koordynator fallback",
            });
        Assert.Equal(HttpStatusCode.OK, coordinatorApprove.StatusCode);
    }

    [Fact]
    public async Task Coordinator_can_reject_before_with_note_and_partner_view_remains_read_only()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        var partnerToken = await Login(seeded.PartnerLogin, "HASLO-PARTNER");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);
        using var partnerClient = CreateAuthedClient(partnerToken);

        await EnsureActiveContract(seeded, templateDayOfWeek: 2, leadTimeDays: 7);

        var orderId = await CreatePartnerExecutionOrder(
            seeded,
            specialistClient,
            coordinatorClient,
            "Warszawa, ul. Bez PDF 15",
            "SAP-PARTNER-REJECT",
            includeGeneratedWorkDocumentation: false);

        var initialView = await partnerClient.GetFromJsonAsync<PartnerOrderViewResponse>($"/api/orders-v2/orders/{orderId}/partner-view");
        Assert.NotNull(initialView);
        Assert.False(initialView.WorkDocumentation.IsAvailable);
        Assert.Null(initialView.WorkDocumentation.DownloadUrl);
        Assert.Equal("pending", initialView.BeforePartnerConfirmation.Status);

        var reject = await coordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/foreman-workflow/before/decision",
            new
            {
                decision = "rejected",
                note = "Brakuje ujecia rogu instalacji",
            });
        Assert.Equal(HttpStatusCode.OK, reject.StatusCode);

        var updatedView = await partnerClient.GetFromJsonAsync<PartnerOrderViewResponse>($"/api/orders-v2/orders/{orderId}/partner-view");
        Assert.NotNull(updatedView);
        Assert.Equal("rejected", updatedView.BeforePartnerConfirmation.Status);
        Assert.Equal("Brakuje ujecia rogu instalacji", updatedView.BeforePartnerConfirmation.Note);
        Assert.NotEmpty(updatedView.BeforePhotos);
        Assert.DoesNotContain("approve_before", updatedView.AvailableActions);
        Assert.DoesNotContain("reject_before", updatedView.AvailableActions);
    }

    [Fact]
    public async Task Partner_view_exposes_pending_PO_with_lean_after_photo_contract()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        var partnerToken = await Login(seeded.PartnerLogin, "HASLO-PARTNER");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);
        using var partnerClient = CreateAuthedClient(partnerToken);

        await EnsureActiveContract(seeded, templateDayOfWeek: 2, leadTimeDays: 7);

        var orderId = await CreatePartnerExecutionOrder(
            seeded,
            specialistClient,
            coordinatorClient,
            "Warszawa, ul. PO Contract 19",
            "SAP-PARTNER-PO-CONTRACT");

        var seedPendingWorkDocumentation = await _fixture.Client.PostAsync($"/api/test/orders-v2/orders/{orderId}/seed-deferred-foreman-cro-work-documentation", content: null);
        Assert.Equal(HttpStatusCode.NoContent, seedPendingWorkDocumentation.StatusCode);

        var partnerView = await partnerClient.GetFromJsonAsync<PartnerOrderViewResponse>($"/api/orders-v2/orders/{orderId}/partner-view");
        Assert.NotNull(partnerView);
        Assert.Equal("pending", partnerView.AfterPartnerConfirmation.Status);
        Assert.Equal("confirmed", partnerView.BeforePartnerConfirmation.Status);
        Assert.NotEmpty(partnerView.AfterPhotos);
        Assert.NotEmpty(partnerView.AfterAttempts);
        Assert.Equal("pending", partnerView.AfterAttempts[0].Status);
        Assert.Contains("approve_after", partnerView.AvailableActions);
        Assert.Contains("reject_after", partnerView.AvailableActions);

        var afterPhoto = partnerView.AfterPhotos[0];
        Assert.False(string.IsNullOrWhiteSpace(afterPhoto.MediaId));
        Assert.False(string.IsNullOrWhiteSpace(afterPhoto.CompletedAt));
    }

    [Fact]
    public async Task Before_retry_history_is_visible_for_partner_and_foreman_after_rejection_and_resubmit_without_new_photos()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        var partnerToken = await Login(seeded.PartnerLogin, "HASLO-PARTNER");
        var foremanToken = await Login(seeded.SubcontractorLogin, "HASLO5");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);
        using var partnerClient = CreateAuthedClient(partnerToken);
        using var foremanClient = CreateAuthedClient(foremanToken);

        await EnsureActiveContract(seeded, templateDayOfWeek: 2, leadTimeDays: 7);

        var orderId = await CreatePartnerExecutionOrder(
            seeded,
            specialistClient,
            coordinatorClient,
            "Warszawa, ul. Retry 16",
            "SAP-PARTNER-RETRY");

        var assignSubcontractor = await coordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/subcontractor-assignment",
            new
            {
                subcontractorId = seeded.SubcontractorId,
            });
        Assert.Equal(HttpStatusCode.OK, assignSubcontractor.StatusCode);

        var reject = await coordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/foreman-workflow/before/decision",
            new
            {
                decision = "rejected",
                note = "Dodaj prosze dodatkowe zdjecie rogu instalacji",
            });
        Assert.Equal(HttpStatusCode.OK, reject.StatusCode);

        var foremanRejected = await foremanClient.GetFromJsonAsync<ForemanWorkflowResponse>($"/api/orders-v2/orders/{orderId}/foreman-workflow");
        Assert.NotNull(foremanRejected);
        Assert.Equal("rejected", foremanRejected.BeforePartnerConfirmation.Status);
        Assert.NotNull(foremanRejected.LatestBeforeAttempt);
        Assert.Equal(1, foremanRejected.LatestBeforeAttempt.AttemptNumber);
        Assert.Equal("rejected", foremanRejected.LatestBeforeAttempt.Status);
        Assert.Equal("Dodaj prosze dodatkowe zdjecie rogu instalacji", foremanRejected.LatestBeforeAttempt.DecisionNote);
        Assert.NotEmpty(foremanRejected.LatestBeforeAttempt.Photos);
        Assert.NotNull(foremanRejected.BeforeDraft);
        Assert.Equal(2, foremanRejected.BeforeDraft.AttemptNumber);
        Assert.Equal("rejected_resubmission", foremanRejected.BeforeDraft.Status);

        var resend = await foremanClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/foreman-workflow/before/submit",
            new
            {
                mutationId = $"retry-{Guid.NewGuid():N}",
            });
        Assert.Equal(HttpStatusCode.OK, resend.StatusCode);

        var partnerView = await partnerClient.GetFromJsonAsync<PartnerOrderViewResponse>($"/api/orders-v2/orders/{orderId}/partner-view");
        Assert.NotNull(partnerView);
        Assert.Equal("pending", partnerView.BeforePartnerConfirmation.Status);
        Assert.Equal(2, partnerView.BeforeAttempts.Count);
        Assert.Equal(2, partnerView.BeforeAttempts[0].AttemptNumber);
        Assert.Equal("pending", partnerView.BeforeAttempts[0].Status);
        Assert.Equal(1, partnerView.BeforeAttempts[1].AttemptNumber);
        Assert.Equal("rejected", partnerView.BeforeAttempts[1].Status);
        Assert.Equal("Dodaj prosze dodatkowe zdjecie rogu instalacji", partnerView.BeforeAttempts[1].DecisionNote);
        Assert.False(string.IsNullOrWhiteSpace(partnerView.BeforeAttempts[1].Photos[0].PrimaryTag));
        Assert.Equal(
            partnerView.BeforeAttempts[1].Photos.Select(x => x.MediaId).OrderBy(x => x).ToArray(),
            partnerView.BeforeAttempts[0].Photos.Select(x => x.MediaId).OrderBy(x => x).ToArray());
    }

    [Fact]
    public async Task Foreman_before_start_opens_empty_attempt_one_and_repeated_start_keeps_the_same_draft()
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
            "Warszawa, ul. Start 18",
            "SAP-PARTNER-BEFORE-START",
            seedPendingBeforeReview: false);

        var assignSubcontractor = await coordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/subcontractor-assignment",
            new
            {
                subcontractorId = seeded.SubcontractorId,
            });
        Assert.Equal(HttpStatusCode.OK, assignSubcontractor.StatusCode);

        var startMutationId = $"before-start-{Guid.NewGuid():N}";
        var start = await foremanClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/foreman-workflow/before/start",
            new
            {
                mutationId = startMutationId,
            });
        Assert.Equal(HttpStatusCode.OK, start.StatusCode);

        var repeatedStart = await foremanClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/foreman-workflow/before/start",
            new
            {
                mutationId = startMutationId,
            });
        Assert.Equal(HttpStatusCode.OK, repeatedStart.StatusCode);

        var workflow = await foremanClient.GetFromJsonAsync<OrderV2ForemanWorkflowResponse>($"/api/orders-v2/orders/{orderId}/foreman-workflow");
        Assert.NotNull(workflow);
        Assert.Equal("in_progress", workflow.StepStatuses.Before);
        Assert.NotNull(workflow.BeforeDraft);
        Assert.Equal("initial_draft", workflow.BeforeDraft.Status);
        Assert.Equal(1, workflow.BeforeDraft.AttemptNumber);
        Assert.Null(workflow.BeforeDraft.BaseAttemptNumber);
        Assert.Empty(workflow.BeforeDraft.Photos ?? []);
        Assert.Empty(workflow.BeforePhotos ?? []);
    }

    [Fact]
    public async Task Before_attempt_snapshot_remains_immutable_when_foreman_replaces_draft_photo_after_rejection()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        var partnerToken = await Login(seeded.PartnerLogin, "HASLO-PARTNER");
        var foremanToken = await Login(seeded.SubcontractorLogin, "HASLO5");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);
        using var partnerClient = CreateAuthedClient(partnerToken);
        using var foremanClient = CreateAuthedClient(foremanToken);

        await EnsureActiveContract(seeded, templateDayOfWeek: 2, leadTimeDays: 7);

        var orderId = await CreatePartnerExecutionOrder(
            seeded,
            specialistClient,
            coordinatorClient,
            "Warszawa, ul. Immutable Replace 17",
            "SAP-PARTNER-IMMUTABLE-REPLACE");

        var assignSubcontractor = await coordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/subcontractor-assignment",
            new
            {
                subcontractorId = seeded.SubcontractorId,
            });
        Assert.Equal(HttpStatusCode.OK, assignSubcontractor.StatusCode);

        var reject = await coordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/foreman-workflow/before/decision",
            new
            {
                decision = "rejected",
                note = "To zdjecie trzeba poprawic",
            });
        Assert.Equal(HttpStatusCode.OK, reject.StatusCode);

        var initialPartnerView = await partnerClient.GetFromJsonAsync<PartnerOrderViewResponse>($"/api/orders-v2/orders/{orderId}/partner-view");
        Assert.NotNull(initialPartnerView);
        var rejectedAttempt = Assert.Single(initialPartnerView.BeforeAttempts);
        var originalSnapshotIds = rejectedAttempt.Photos.Select(x => x.MediaId).OrderBy(x => x).ToArray();
        var snapshotPhoto = rejectedAttempt.Photos[0];

        var initialForemanWorkflow = await foremanClient.GetFromJsonAsync<ForemanWorkflowResponse>($"/api/orders-v2/orders/{orderId}/foreman-workflow");
        Assert.NotNull(initialForemanWorkflow);
        Assert.NotNull(initialForemanWorkflow.BeforePhotos);
        var draftPhotoToReplace = Assert.Single(initialForemanWorkflow.BeforePhotos, photo => photo.MediaId == snapshotPhoto.MediaId);

        var replacement = await UploadInitializedForemanMedia(
            foremanClient,
            orderId,
            context: "before",
            clientMediaId: $"replace-{Guid.NewGuid():N}");

        var replaceMutationId = $"replace-{Guid.NewGuid():N}";
        var replace = await CompleteForemanMediaReplacement(
            foremanClient,
            orderId,
            replacement.MediaId,
            draftPhotoToReplace.MediaId,
            replaceMutationId,
            tagKind: "preset",
            tagValue: "wejscie",
            additionalTags:
            [
                new ForemanPhotoTagPayload("custom", "po_poprawce"),
            ]);
        Assert.Equal(HttpStatusCode.OK, replace.StatusCode);

        var repeatedReplace = await CompleteForemanMediaReplacement(
            foremanClient,
            orderId,
            replacement.MediaId,
            draftPhotoToReplace.MediaId,
            replaceMutationId,
            tagKind: "preset",
            tagValue: "wejscie",
            additionalTags:
            [
                new ForemanPhotoTagPayload("custom", "po_poprawce"),
            ]);
        Assert.Equal(HttpStatusCode.OK, repeatedReplace.StatusCode);

        var updatedForemanWorkflow = await foremanClient.GetFromJsonAsync<ForemanWorkflowResponse>($"/api/orders-v2/orders/{orderId}/foreman-workflow");
        Assert.NotNull(updatedForemanWorkflow);
        Assert.NotNull(updatedForemanWorkflow.BeforePhotos);
        Assert.Contains(updatedForemanWorkflow.BeforePhotos, photo => photo.MediaId == replacement.MediaId);
        Assert.DoesNotContain(updatedForemanWorkflow.BeforePhotos, photo => photo.MediaId == draftPhotoToReplace.MediaId);

        var updatedPartnerView = await partnerClient.GetFromJsonAsync<PartnerOrderViewResponse>($"/api/orders-v2/orders/{orderId}/partner-view");
        Assert.NotNull(updatedPartnerView);
        var archivedAttempt = Assert.Single(updatedPartnerView.BeforeAttempts);
        Assert.Equal(originalSnapshotIds, archivedAttempt.Photos.Select(x => x.MediaId).OrderBy(x => x).ToArray());
        Assert.Contains(archivedAttempt.Photos, photo => photo.MediaId == snapshotPhoto.MediaId);
        Assert.DoesNotContain(archivedAttempt.Photos, photo => photo.MediaId == replacement.MediaId);
        var archivedSnapshotPhoto = Assert.Single(archivedAttempt.Photos, photo => photo.MediaId == snapshotPhoto.MediaId);
        Assert.Equal(snapshotPhoto.PrimaryTag, archivedSnapshotPhoto.PrimaryTag);
        Assert.Equal(
            snapshotPhoto.AdditionalTags.Select(x => $"{x.Kind}:{x.Value}").OrderBy(x => x).ToArray(),
            archivedSnapshotPhoto.AdditionalTags.Select(x => $"{x.Kind}:{x.Value}").OrderBy(x => x).ToArray());
    }

    [Fact]
    public async Task Before_attempt_snapshot_remains_immutable_when_foreman_updates_draft_tags_after_rejection()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        var partnerToken = await Login(seeded.PartnerLogin, "HASLO-PARTNER");
        var foremanToken = await Login(seeded.SubcontractorLogin, "HASLO5");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);
        using var partnerClient = CreateAuthedClient(partnerToken);
        using var foremanClient = CreateAuthedClient(foremanToken);

        await EnsureActiveContract(seeded, templateDayOfWeek: 2, leadTimeDays: 7);

        var orderId = await CreatePartnerExecutionOrder(
            seeded,
            specialistClient,
            coordinatorClient,
            "Warszawa, ul. Immutable Tags 18",
            "SAP-PARTNER-IMMUTABLE-TAGS");

        var assignSubcontractor = await coordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/subcontractor-assignment",
            new
            {
                subcontractorId = seeded.SubcontractorId,
            });
        Assert.Equal(HttpStatusCode.OK, assignSubcontractor.StatusCode);

        var reject = await coordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/foreman-workflow/before/decision",
            new
            {
                decision = "rejected",
                note = "Prosze poprawic tagi i opis ujecia",
            });
        Assert.Equal(HttpStatusCode.OK, reject.StatusCode);

        var initialPartnerView = await partnerClient.GetFromJsonAsync<PartnerOrderViewResponse>($"/api/orders-v2/orders/{orderId}/partner-view");
        Assert.NotNull(initialPartnerView);
        var rejectedAttempt = Assert.Single(initialPartnerView.BeforeAttempts);
        var snapshotPhoto = rejectedAttempt.Photos[0];
        var originalTagPairs = snapshotPhoto.AdditionalTags.Select(x => $"{x.Kind}:{x.Value}").OrderBy(x => x).ToArray();

        var updateTags = await foremanClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/foreman-media/{snapshotPhoto.MediaId}/tags",
            new
            {
                mutationId = $"tags-{Guid.NewGuid():N}",
                tagKind = "preset",
                tagValue = "sala",
                additionalTags = new[]
                {
                    new { kind = "custom", value = "po-retuszu" },
                    new { kind = "custom", value = "rog" },
                },
            });
        Assert.Equal(HttpStatusCode.OK, updateTags.StatusCode);

        var updatedForemanWorkflow = await foremanClient.GetFromJsonAsync<ForemanWorkflowResponse>($"/api/orders-v2/orders/{orderId}/foreman-workflow");
        Assert.NotNull(updatedForemanWorkflow);
        Assert.NotNull(updatedForemanWorkflow.BeforePhotos);
        var updatedDraftPhoto = Assert.Single(updatedForemanWorkflow.BeforePhotos, photo => photo.MediaId == snapshotPhoto.MediaId);
        Assert.Equal("sala", updatedDraftPhoto.TagValue);
        Assert.Equal(
            ["custom:po-retuszu", "custom:rog"],
            updatedDraftPhoto.AdditionalTags.Select(x => $"{x.Kind}:{x.Value}").OrderBy(x => x).ToArray());

        var updatedPartnerView = await partnerClient.GetFromJsonAsync<PartnerOrderViewResponse>($"/api/orders-v2/orders/{orderId}/partner-view");
        Assert.NotNull(updatedPartnerView);
        var archivedAttempt = Assert.Single(updatedPartnerView.BeforeAttempts);
        var archivedSnapshotPhoto = Assert.Single(archivedAttempt.Photos, photo => photo.MediaId == snapshotPhoto.MediaId);
        Assert.Equal(snapshotPhoto.PrimaryTag, archivedSnapshotPhoto.PrimaryTag);
        Assert.Equal(originalTagPairs, archivedSnapshotPhoto.AdditionalTags.Select(x => $"{x.Kind}:{x.Value}").OrderBy(x => x).ToArray());
    }

    [Fact]
    public async Task Foreman_workflow_exposes_live_before_draft_after_partner_rejection_and_clears_it_after_resubmit()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        var partnerToken = await Login(seeded.PartnerLogin, "HASLO-PARTNER");
        var foremanToken = await Login(seeded.SubcontractorLogin, "HASLO5");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);
        using var partnerClient = CreateAuthedClient(partnerToken);
        using var foremanClient = CreateAuthedClient(foremanToken);

        await EnsureActiveContract(seeded, templateDayOfWeek: 2, leadTimeDays: 7);

        var orderId = await CreatePartnerExecutionOrder(
            seeded,
            specialistClient,
            coordinatorClient,
            "Warszawa, ul. Live Draft 19",
            "SAP-PARTNER-LIVE-DRAFT");

        var assignSubcontractor = await coordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/subcontractor-assignment",
            new
            {
                subcontractorId = seeded.SubcontractorId,
            });
        Assert.Equal(HttpStatusCode.OK, assignSubcontractor.StatusCode);

        var reject = await coordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/foreman-workflow/before/decision",
            new
            {
                decision = "rejected",
                note = "Popraw prosze wejscie",
            });
        Assert.Equal(HttpStatusCode.OK, reject.StatusCode);

        var rejectedWorkflow = await coordinatorClient.GetFromJsonAsync<ForemanWorkflowResponse>($"/api/orders-v2/orders/{orderId}/foreman-workflow");
        Assert.NotNull(rejectedWorkflow);
        Assert.NotNull(rejectedWorkflow.BeforeDraft);
        Assert.Equal("rejected_resubmission", rejectedWorkflow.BeforeDraft.Status);
        Assert.Equal(1, rejectedWorkflow.BeforeDraft.BaseAttemptNumber);
        Assert.Equal(
            rejectedWorkflow.BeforeAttempts![0].Photos.Select(x => x.MediaId).OrderBy(x => x).ToArray(),
            rejectedWorkflow.BeforeDraft.Photos.Select(x => x.MediaId).OrderBy(x => x).ToArray());

        var draftPhotoToReplace = rejectedWorkflow.BeforeDraft.Photos[0];
        var replacement = await UploadInitializedForemanMedia(
            foremanClient,
            orderId,
            context: "before",
            clientMediaId: $"draft-live-{Guid.NewGuid():N}");

        var replace = await CompleteForemanMediaReplacement(
            foremanClient,
            orderId,
            replacement.MediaId,
            draftPhotoToReplace.MediaId,
            $"replace-live-{Guid.NewGuid():N}",
            tagKind: "preset",
            tagValue: "tabliczka",
            additionalTags:
            [
                new ForemanPhotoTagPayload("custom", "na_zywo"),
            ]);
        Assert.Equal(HttpStatusCode.OK, replace.StatusCode);

        var updatedWorkflow = await coordinatorClient.GetFromJsonAsync<ForemanWorkflowResponse>($"/api/orders-v2/orders/{orderId}/foreman-workflow");
        Assert.NotNull(updatedWorkflow);
        Assert.NotNull(updatedWorkflow.BeforeDraft);
        Assert.Contains(updatedWorkflow.BeforeDraft.Photos, photo => photo.MediaId == replacement.MediaId);
        Assert.DoesNotContain(updatedWorkflow.BeforeDraft.Photos, photo => photo.MediaId == draftPhotoToReplace.MediaId);
        Assert.Contains(updatedWorkflow.BeforeAttempts![0].Photos, photo => photo.MediaId == draftPhotoToReplace.MediaId);

        var resend = await foremanClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/foreman-workflow/before/submit",
            new
            {
                mutationId = $"resend-live-{Guid.NewGuid():N}",
            });
        Assert.Equal(HttpStatusCode.OK, resend.StatusCode);

        var resentWorkflow = await coordinatorClient.GetFromJsonAsync<ForemanWorkflowResponse>($"/api/orders-v2/orders/{orderId}/foreman-workflow");
        Assert.NotNull(resentWorkflow);
        Assert.Null(resentWorkflow.BeforeDraft);
        Assert.Equal(2, resentWorkflow.BeforeAttempts!.Count);
        Assert.Equal(2, resentWorkflow.BeforeAttempts[0].AttemptNumber);
        Assert.Contains(resentWorkflow.BeforeAttempts[0].Photos, photo => photo.MediaId == replacement.MediaId);
    }

    [Fact]
    public async Task Before_attempt_snapshot_keeps_updated_tags_when_foreman_resends_retagged_draft()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        var partnerToken = await Login(seeded.PartnerLogin, "HASLO-PARTNER");
        var foremanToken = await Login(seeded.SubcontractorLogin, "HASLO5");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);
        using var partnerClient = CreateAuthedClient(partnerToken);
        using var foremanClient = CreateAuthedClient(foremanToken);

        await EnsureActiveContract(seeded, templateDayOfWeek: 2, leadTimeDays: 7);

        var orderId = await CreatePartnerExecutionOrder(
            seeded,
            specialistClient,
            coordinatorClient,
            "Warszawa, ul. Snapshot Tags 20",
            "SAP-PARTNER-SNAPSHOT-TAGS");

        var assignSubcontractor = await coordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/subcontractor-assignment",
            new
            {
                subcontractorId = seeded.SubcontractorId,
            });
        Assert.Equal(HttpStatusCode.OK, assignSubcontractor.StatusCode);

        var reject = await coordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/foreman-workflow/before/decision",
            new
            {
                decision = "rejected",
                note = "Popraw tagi w nowej probie",
            });
        Assert.Equal(HttpStatusCode.OK, reject.StatusCode);

        var rejectedView = await partnerClient.GetFromJsonAsync<PartnerOrderViewResponse>($"/api/orders-v2/orders/{orderId}/partner-view");
        Assert.NotNull(rejectedView);
        var attemptOne = Assert.Single(rejectedView.BeforeAttempts);
        var originalPhoto = attemptOne.Photos[0];

        var updateTags = await foremanClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/foreman-media/{originalPhoto.MediaId}/tags",
            new
            {
                mutationId = $"tags-resend-{Guid.NewGuid():N}",
                tagKind = "preset",
                tagValue = "sala",
                additionalTags = new[]
                {
                    new { kind = "custom", value = "tabliczka" },
                    new { kind = "custom", value = "zaplecze" },
                },
            });
        Assert.Equal(HttpStatusCode.OK, updateTags.StatusCode);

        var resend = await foremanClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/foreman-workflow/before/submit",
            new
            {
                mutationId = $"resend-tags-{Guid.NewGuid():N}",
            });
        Assert.Equal(HttpStatusCode.OK, resend.StatusCode);

        var partnerView = await partnerClient.GetFromJsonAsync<PartnerOrderViewResponse>($"/api/orders-v2/orders/{orderId}/partner-view");
        Assert.NotNull(partnerView);
        Assert.Equal(2, partnerView.BeforeAttempts.Count);
        var latestAttempt = partnerView.BeforeAttempts[0];
        var archivedAttempt = partnerView.BeforeAttempts[1];
        var latestPhoto = Assert.Single(latestAttempt.Photos, photo => photo.MediaId == originalPhoto.MediaId);
        var archivedPhoto = Assert.Single(archivedAttempt.Photos, photo => photo.MediaId == originalPhoto.MediaId);

        Assert.Equal("sala", latestPhoto.PrimaryTag);
        Assert.Equal(
            ["custom:tabliczka", "custom:zaplecze"],
            latestPhoto.AdditionalTags.Select(x => $"{x.Kind}:{x.Value}").OrderBy(x => x).ToArray());
        Assert.Equal(originalPhoto.PrimaryTag, archivedPhoto.PrimaryTag);
        Assert.Equal(
            originalPhoto.AdditionalTags.Select(x => $"{x.Kind}:{x.Value}").OrderBy(x => x).ToArray(),
            archivedPhoto.AdditionalTags.Select(x => $"{x.Kind}:{x.Value}").OrderBy(x => x).ToArray());

        var coordinatorWorkflow = await coordinatorClient.GetFromJsonAsync<ForemanWorkflowResponse>($"/api/orders-v2/orders/{orderId}/foreman-workflow");
        Assert.NotNull(coordinatorWorkflow);
        Assert.Equal(2, coordinatorWorkflow.BeforeAttempts!.Count);
        var coordinatorLatestPhoto = Assert.Single(coordinatorWorkflow.BeforeAttempts[0].Photos, photo => photo.MediaId == originalPhoto.MediaId);
        Assert.Equal("sala", coordinatorLatestPhoto.TagValue);
        Assert.Equal(
            ["custom:tabliczka", "custom:zaplecze"],
            coordinatorLatestPhoto.AdditionalTags.Select(x => $"{x.Kind}:{x.Value}").OrderBy(x => x).ToArray());
    }

    [Fact]
    public async Task Before_attempt_snapshot_keeps_replacement_tags_when_foreman_replaces_and_retags_before_resend()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        var partnerToken = await Login(seeded.PartnerLogin, "HASLO-PARTNER");
        var foremanToken = await Login(seeded.SubcontractorLogin, "HASLO5");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);
        using var partnerClient = CreateAuthedClient(partnerToken);
        using var foremanClient = CreateAuthedClient(foremanToken);

        await EnsureActiveContract(seeded, templateDayOfWeek: 2, leadTimeDays: 7);

        var orderId = await CreatePartnerExecutionOrder(
            seeded,
            specialistClient,
            coordinatorClient,
            "Warszawa, ul. Snapshot Replace 21",
            "SAP-PARTNER-SNAPSHOT-REPLACE");

        var assignSubcontractor = await coordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/subcontractor-assignment",
            new
            {
                subcontractorId = seeded.SubcontractorId,
            });
        Assert.Equal(HttpStatusCode.OK, assignSubcontractor.StatusCode);

        var reject = await coordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/foreman-workflow/before/decision",
            new
            {
                decision = "rejected",
                note = "Wymien zdjecie i popraw tagi",
            });
        Assert.Equal(HttpStatusCode.OK, reject.StatusCode);

        var rejectedView = await partnerClient.GetFromJsonAsync<PartnerOrderViewResponse>($"/api/orders-v2/orders/{orderId}/partner-view");
        Assert.NotNull(rejectedView);
        var attemptOne = Assert.Single(rejectedView.BeforeAttempts);
        var originalPhoto = attemptOne.Photos[0];

        var replacement = await UploadInitializedForemanMedia(
            foremanClient,
            orderId,
            context: "before",
            clientMediaId: $"replace-tags-{Guid.NewGuid():N}");

        var replace = await CompleteForemanMediaReplacement(
            foremanClient,
            orderId,
            replacement.MediaId,
            originalPhoto.MediaId,
            $"replace-tags-{Guid.NewGuid():N}",
            tagKind: "preset",
            tagValue: "sprzet",
            additionalTags:
            [
                new ForemanPhotoTagPayload("custom", "tymczasowe"),
            ]);
        Assert.Equal(HttpStatusCode.OK, replace.StatusCode);

        var updateReplacementTags = await foremanClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/foreman-media/{replacement.MediaId}/tags",
            new
            {
                mutationId = $"retag-replacement-{Guid.NewGuid():N}",
                tagKind = "preset",
                tagValue = "sala",
                additionalTags = new[]
                {
                    new { kind = "custom", value = "podloga" },
                    new { kind = "custom", value = "wejscie" },
                },
            });
        Assert.Equal(HttpStatusCode.OK, updateReplacementTags.StatusCode);

        var resend = await foremanClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/foreman-workflow/before/submit",
            new
            {
                mutationId = $"resend-replacement-{Guid.NewGuid():N}",
            });
        Assert.Equal(HttpStatusCode.OK, resend.StatusCode);

        var partnerView = await partnerClient.GetFromJsonAsync<PartnerOrderViewResponse>($"/api/orders-v2/orders/{orderId}/partner-view");
        Assert.NotNull(partnerView);
        Assert.Equal(2, partnerView.BeforeAttempts.Count);
        var latestAttempt = partnerView.BeforeAttempts[0];
        var archivedAttempt = partnerView.BeforeAttempts[1];
        var latestPhoto = Assert.Single(latestAttempt.Photos, photo => photo.MediaId == replacement.MediaId);

        Assert.Equal("sala", latestPhoto.PrimaryTag);
        Assert.Equal(
            ["custom:podloga", "custom:wejscie"],
            latestPhoto.AdditionalTags.Select(x => $"{x.Kind}:{x.Value}").OrderBy(x => x).ToArray());
        Assert.DoesNotContain(latestAttempt.Photos, photo => photo.MediaId == originalPhoto.MediaId);
        Assert.Contains(archivedAttempt.Photos, photo => photo.MediaId == originalPhoto.MediaId);
        Assert.DoesNotContain(archivedAttempt.Photos, photo => photo.MediaId == replacement.MediaId);

        var coordinatorWorkflow = await coordinatorClient.GetFromJsonAsync<ForemanWorkflowResponse>($"/api/orders-v2/orders/{orderId}/foreman-workflow");
        Assert.NotNull(coordinatorWorkflow);
        Assert.Equal(2, coordinatorWorkflow.BeforeAttempts!.Count);
        var coordinatorLatestPhoto = Assert.Single(coordinatorWorkflow.BeforeAttempts[0].Photos, photo => photo.MediaId == replacement.MediaId);
        Assert.Equal("sala", coordinatorLatestPhoto.TagValue);
        Assert.Equal(
            ["custom:podloga", "custom:wejscie"],
            coordinatorLatestPhoto.AdditionalTags.Select(x => $"{x.Kind}:{x.Value}").OrderBy(x => x).ToArray());
    }

    private async Task<Guid> CreatePartnerExecutionOrder(
        SeededOrdersV2Fixture seeded,
        HttpClient specialistClient,
        HttpClient coordinatorClient,
        string location,
        string sapNumber,
        bool finalizeForSettlement = false,
        bool includeGeneratedWorkDocumentation = true,
        bool seedPendingBeforeReview = true,
        HttpClient? partnerClient = null)
    {
        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location,
            sapNumber,
            executionDate = "2026-04-01",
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
            copperInstallationScope = "Demontaz pionu",
            aggregatesLocation = "Dach",
            crewWorkLimitations = "Praca 08:00-16:00",
            itemsToTake = "Rury miedziane",
            itemsToWarehouse = "Agregat",
            additionalInformation = "Koordynator na miejscu",
        });
        Assert.Equal(HttpStatusCode.OK, updateTechnical.StatusCode);

        var markReady = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/CompleteTechnicalDataBefore72h", content: null);
        Assert.Equal(HttpStatusCode.OK, markReady.StatusCode);

        var workerResponse = await coordinatorClient.PostAsJsonAsync("/api/orders-v2/workers", new
        {
            firstName = "Jan",
            lastName = "Brygadzista",
            phone = "+48 700 555 123",
            email = $"partner-foreman-{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, workerResponse.StatusCode);
        var worker = await workerResponse.Content.ReadFromJsonAsync<OrderV2WorkerCreateResponse>();
        Assert.NotNull(worker);

        var updateCoordinatorDataCollection = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji",
            new
            {
                estimatedAmount = "2300",
                foremanWorkerId = worker.WorkerId,
                workerIds = new[] { worker.WorkerId },
                subcontractorId = string.Empty,
        });
        Assert.Equal(HttpStatusCode.OK, updateCoordinatorDataCollection.StatusCode);

        var startExecution = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/StartExecution", content: null);
        Assert.Equal(HttpStatusCode.OK, startExecution.StatusCode);

        if (!finalizeForSettlement && seedPendingBeforeReview)
        {
            var seedPendingBeforeReviewResponse = await _fixture.Client.PostAsync(
                $"/api/test/orders-v2/orders/{created.OrderId}/seed-pending-foreman-before-review",
                content: null);
            Assert.Equal(HttpStatusCode.NoContent, seedPendingBeforeReviewResponse.StatusCode);
        }
        else if (finalizeForSettlement)
        {
            var seedCompletedWorkDocumentation = await _fixture.Client.PostAsync(
                $"/api/test/orders-v2/orders/{created.OrderId}/seed-complete-foreman-work-documentation",
                content: null);
            Assert.Equal(HttpStatusCode.NoContent, seedCompletedWorkDocumentation.StatusCode);
        }

        if (includeGeneratedWorkDocumentation)
        {
            var generateGeneratedWorkDocumentation = await GenerateGeneratedWorkDocumentationPdf(coordinatorClient, created.OrderId);
            Assert.Equal(HttpStatusCode.OK, generateGeneratedWorkDocumentation.StatusCode);
        }

        if (!finalizeForSettlement)
            return created.OrderId;

        if (!includeGeneratedWorkDocumentation)
        {
            var generateGeneratedWorkDocumentation = await GenerateGeneratedWorkDocumentationPdf(coordinatorClient, created.OrderId);
            Assert.Equal(HttpStatusCode.OK, generateGeneratedWorkDocumentation.StatusCode);
        }

        var approveWorkDocumentation = await coordinatorClient.PostAsync(
            $"/api/orders-v2/orders/{created.OrderId}/work-documentation/coordinator-approval",
            content: null);
        Assert.Equal(HttpStatusCode.OK, approveWorkDocumentation.StatusCode);

        Assert.NotNull(partnerClient);

        // Modernization protocol approval gates both execution close and invoice issuance.
        var generateProtocol = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/modernization-protocol/generate", content: null);
        Assert.Equal(HttpStatusCode.OK, generateProtocol.StatusCode);

        var uploadSignedProtocol = await UploadSignedModernizationProtocol(partnerClient!, created.OrderId);
        Assert.Equal(HttpStatusCode.OK, uploadSignedProtocol.StatusCode);

        var approveSignedProtocol = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/modernization-protocol/approve", content: null);
        Assert.Equal(HttpStatusCode.OK, approveSignedProtocol.StatusCode);

        var markExecutionDone = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/MarkExecutionDone", content: null);
        Assert.Equal(HttpStatusCode.OK, markExecutionDone.StatusCode);

        var markInvoiceIssued = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/MarkInvoiceIssued", content: null);
        Assert.Equal(HttpStatusCode.OK, markInvoiceIssued.StatusCode);

        return created.OrderId;
    }

    private async Task PrepareFinalGeneratedWorkDocumentationForSigning(HttpClient coordinatorClient, Guid orderId)
    {
        var seedCompletedWorkDocumentation = await _fixture.Client.PostAsync(
            $"/api/test/orders-v2/orders/{orderId}/seed-complete-foreman-work-documentation",
            content: null);
        Assert.Equal(HttpStatusCode.NoContent, seedCompletedWorkDocumentation.StatusCode);

        var generateGeneratedWorkDocumentation = await GenerateGeneratedWorkDocumentationPdf(coordinatorClient, orderId);
        Assert.Equal(HttpStatusCode.OK, generateGeneratedWorkDocumentation.StatusCode);
    }

    private async Task ApproveFinalGeneratedWorkDocumentationForSigning(HttpClient coordinatorClient, Guid orderId)
    {
        await PrepareFinalGeneratedWorkDocumentationForSigning(coordinatorClient, orderId);

        var approveSourceWorkDocumentation = await ApproveWorkDocumentation(coordinatorClient, orderId);
        var approveSourceWorkDocumentationPayload = await approveSourceWorkDocumentation.Content.ReadAsStringAsync();
        Assert.True(
            approveSourceWorkDocumentation.StatusCode == HttpStatusCode.OK,
            $"Approve coordinator workDocumentation failed: {(int)approveSourceWorkDocumentation.StatusCode} {approveSourceWorkDocumentation.StatusCode} {approveSourceWorkDocumentationPayload}");
    }

    private sealed record PartnerMobileListItemResponse(
        Guid OrderId,
        string OrderNumber,
        string BusinessStatus,
        string ListKind,
        bool RequiresBeforeDecision,
        string? ForemanWorkflowStatus);

    private sealed record PartnerOrderViewResponse(
        Guid OrderId,
        string OrderNumber,
        string ExecutionDate,
        string Location,
        string BusinessStatus,
        string? ForemanWorkflowStatus,
        PartnerForemanContactResponse ForemanContact,
        PartnerBeforeConfirmationResponse BeforePartnerConfirmation,
        PartnerAfterConfirmationResponse AfterPartnerConfirmation,
        PartnerWorkDocumentationResponse WorkDocumentation,
        List<PartnerBeforePhotoResponse> BeforePhotos,
        List<PartnerAfterPhotoResponse> AfterPhotos,
        List<PartnerBeforeAttemptResponse> BeforeAttempts,
        List<PartnerAfterAttemptResponse> AfterAttempts,
        List<string> AvailableActions);

    private sealed record PartnerForemanContactResponse(
        string FullName,
        string Phone,
        string ContactPrompt);

    private sealed record PartnerBeforeConfirmationResponse(
        string Status,
        string? SentAt,
        string? ConfirmedAt,
        string? ApprovedByRole,
        string? Note);

    private sealed record PartnerAfterConfirmationResponse(
        string Status,
        string? SentAt,
        string? ConfirmedAt,
        string? ApprovedByRole,
        string? Note);

    private sealed record PartnerWorkDocumentationResponse(
        bool IsAvailable,
        string? FileName,
        string? DownloadUrl,
        string? Fingerprint,
        string Status,
        string? GeneratedAt,
        string ApprovalStatus);

    private sealed record PartnerBeforePhotoResponse(
        string MediaId,
        string? PreviewUrl,
        string CompletedAt,
        string? PrimaryTag,
        List<PartnerPhotoTagResponse> AdditionalTags);

    private sealed record PartnerPhotoTagResponse(
        string Kind,
        string Value);

    private sealed record PartnerBeforeAttemptResponse(
        int AttemptNumber,
        string Status,
        string SubmittedAt,
        string? DecidedAt,
        string? DecidedByRole,
        string? DecisionNote,
        List<PartnerBeforePhotoResponse> Photos);

    private sealed record PartnerAfterPhotoResponse(
        string MediaId,
        string? PreviewUrl,
        string CompletedAt);

    private sealed record PartnerAfterAttemptResponse(
        int AttemptNumber,
        string Status,
        string SubmittedAt,
        string? DecidedAt,
        string? DecidedByRole,
        string? DecisionNote,
        List<PartnerAfterPhotoResponse> Photos);

    private sealed record ForemanWorkflowResponse(
        Guid OrderId,
        string ForemanWorkflowStatus,
        ForemanBeforeConfirmationResponse BeforePartnerConfirmation,
        ForemanLatestBeforeAttemptResponse? LatestBeforeAttempt,
        ForemanBeforeDraftResponse? BeforeDraft,
        List<ForemanWorkflowPhotoResponse>? BeforePhotos,
        List<ForemanLatestBeforeAttemptResponse>? BeforeAttempts);

    private sealed record ForemanBeforeConfirmationResponse(
        string Status,
        string? SentAt,
        string? ConfirmedAt,
        string? DecisionNote);

    private sealed record ForemanLatestBeforeAttemptResponse(
        int AttemptNumber,
        string Status,
        string SubmittedAt,
        string? DecidedAt,
        string? DecidedByRole,
        string? DecisionNote,
        List<ForemanWorkflowPhotoResponse> Photos);

    private sealed record ForemanBeforeDraftResponse(
        string Status,
        int? BaseAttemptNumber,
        int? AttemptNumber,
        List<ForemanWorkflowPhotoResponse> Photos);

    private sealed record ForemanWorkflowPhotoResponse(
        string MediaId,
        string? ClientMediaId,
        string? PreviewUrl,
        string? StoredPath,
        string? TagKind,
        string? TagValue,
        List<PartnerPhotoTagResponse> AdditionalTags,
        string CompletedAt);
}
