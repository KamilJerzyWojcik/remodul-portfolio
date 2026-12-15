using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.Extensions.DependencyInjection;
using Remodul.Notifications.Infrastructure;

namespace Remodul.Api.IntegrationTests;

public sealed partial class OrdersV2FlowTests
{
    [Fact]
    public async Task Coordinator_pwa_tasks_returns_new_order_alert_active_detail_and_no_actor_fields()
    {
        await ResetTestState();
        ResetWebPushAttempts();
        var seeded = await SeedOrdersV2Fixture();

        using var specialistSession = await LoginSession(seeded.SpecialistLogin, "HASLO2");
        using var coordinatorSession = await LoginSession(seeded.CoordinatorLogin, "HASLO4");
        using var outsiderCoordinatorSession = await LoginSession(seeded.OutsiderCoordinatorLogin, "HASLO8");

        var created = await CreateCoordinatorPwaTestOrder(
            specialistSession.Client,
            seeded,
            "Warszawa, ul. Koordynatora 7",
            "SAP-PWA-COORD-01",
            "2026-03-10");

        var submit = await specialistSession.Client.PostAsync(
            $"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData",
            content: null);
        Assert.Equal(HttpStatusCode.OK, submit.StatusCode);

        var listResponse = await coordinatorSession.Client.GetAsync("/api/pwa/coordinator/tasks");
        Assert.Equal(HttpStatusCode.OK, listResponse.StatusCode);
        var rawList = await listResponse.Content.ReadFromJsonAsync<JsonObject>();
        Assert.NotNull(rawList);
        AssertDoesNotExposeCoordinatorAlertActor(rawList);

        var list = rawList.Deserialize<CoordinatorPwaTasksResponse>(CoordinatorPwaJsonOptions);
        Assert.NotNull(list);
        var alert = Assert.Single(list.Alerts);
        Assert.Equal(created.OrderId, alert.OrderId);
        Assert.Equal("NewOrder", alert.EventKind);
        Assert.Equal("Nowe zlecenie", alert.EventLabel);
        Assert.Equal(created.OrderNumber, alert.OrderNumber);
        Assert.Equal("Warszawa, ul. Koordynatora 7", alert.Location);
        Assert.NotEqual(default, alert.OccurredAt);

        var active = Assert.Single(list.Active, x => x.OrderId == created.OrderId);
        Assert.Equal(created.OrderNumber, active.OrderNumber);
        Assert.Equal("Warszawa, ul. Koordynatora 7", active.Location);
        Assert.Equal("2026-03-10", active.ExecutionDate);
        Assert.Equal("DoUzupelnienia", active.BusinessStatus);

        var detailResponse = await coordinatorSession.Client.GetAsync($"/api/pwa/coordinator/tasks/{created.OrderId}");
        Assert.Equal(HttpStatusCode.OK, detailResponse.StatusCode);
        var rawDetail = await detailResponse.Content.ReadFromJsonAsync<JsonObject>();
        Assert.NotNull(rawDetail);
        AssertDoesNotExposeCoordinatorAlertActor(rawDetail);

        var detail = rawDetail.Deserialize<CoordinatorPwaTaskDetailsResponse>(CoordinatorPwaJsonOptions);
        Assert.NotNull(detail);
        Assert.Equal(created.OrderId, detail.OrderId);
        Assert.Equal(created.OrderNumber, detail.OrderNumber);
        Assert.Equal("Warszawa, ul. Koordynatora 7", detail.Location);
        Assert.Equal("2026-03-10", detail.ExecutionDate);
        Assert.Equal("DoUzupelnienia", detail.BusinessStatus);
        Assert.NotNull(detail.LatestAlert);
        Assert.Equal("NewOrder", detail.LatestAlert.EventKind);
        Assert.Equal("Nowe zlecenie", detail.LatestAlert.EventLabel);

        var outsiderResponse = await outsiderCoordinatorSession.Client.GetAsync($"/api/pwa/coordinator/tasks/{created.OrderId}");
        Assert.Equal(HttpStatusCode.Forbidden, outsiderResponse.StatusCode);
        var outsiderError = await outsiderResponse.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(outsiderError);
        Assert.Equal("TENANT_SCOPE_VIOLATION", outsiderError.Code);
    }

    [Fact]
    public async Task Coordinator_pwa_alerts_keep_specialist_resignation_but_active_excludes_cancelled_order()
    {
        await ResetTestState();
        ResetWebPushAttempts();
        var seeded = await SeedOrdersV2Fixture();

        using var specialistSession = await LoginSession(seeded.SpecialistLogin, "HASLO2");
        using var coordinatorSession = await LoginSession(seeded.CoordinatorLogin, "HASLO4");

        var created = await CreateCoordinatorPwaTestOrder(
            specialistSession.Client,
            seeded,
            "Krakow, ul. Rezygnacji 9",
            "SAP-PWA-COORD-02",
            "2026-03-15");

        var submit = await specialistSession.Client.PostAsync(
            $"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData",
            content: null);
        Assert.Equal(HttpStatusCode.OK, submit.StatusCode);

        var cancel = await specialistSession.Client.PostAsync(
            $"/api/orders-v2/orders/{created.OrderId}/transitions/CancelOrder",
            content: null);
        Assert.Equal(HttpStatusCode.OK, cancel.StatusCode);

        var list = await coordinatorSession.Client.GetFromJsonAsync<CoordinatorPwaTasksResponse>("/api/pwa/coordinator/tasks");
        Assert.NotNull(list);
        Assert.Contains(list.Alerts, x =>
            x.OrderId == created.OrderId
            && x.EventKind == "NewOrder"
            && x.EventLabel == "Nowe zlecenie");
        Assert.Contains(list.Alerts, x =>
            x.OrderId == created.OrderId
            && x.EventKind == "SpecialistResigned"
            && x.EventLabel == "Rezygnacja z zlecenia przez specjaliste");
        Assert.DoesNotContain(list.Active, x => x.OrderId == created.OrderId);

        var detail = await coordinatorSession.Client.GetFromJsonAsync<CoordinatorPwaTaskDetailsResponse>(
            $"/api/pwa/coordinator/tasks/{created.OrderId}");
        Assert.NotNull(detail);
        Assert.Equal("Odwolane", detail.BusinessStatus);
        Assert.NotNull(detail.LatestAlert);
        Assert.Equal("SpecialistResigned", detail.LatestAlert.EventKind);
        Assert.Equal("Rezygnacja z zlecenia przez specjaliste", detail.LatestAlert.EventLabel);
    }

    [Fact]
    public async Task Coordinator_order_alert_push_targets_only_active_coordinators_in_order_tenant()
    {
        await ResetTestState();
        ResetWebPushAttempts();
        var seeded = await SeedOrdersV2Fixture();

        using var specialistSession = await LoginSession(seeded.SpecialistLogin, "HASLO2");
        using var coordinatorSession = await LoginSession(seeded.CoordinatorLogin, "HASLO4");
        using var workerSession = await LoginSession(seeded.WorkerLogin, "HASLO6");
        using var partnerSession = await LoginSession(seeded.PartnerLogin, "HASLO-PARTNER");
        using var outsiderCoordinatorSession = await LoginSession(seeded.OutsiderCoordinatorLogin, "HASLO8");

        await RegisterAndClaimPushSubscription(
            coordinatorSession,
            "install-coordinator-a",
            "https://push.example.test/subscriptions/coordinator-a",
            ["app_release", "orders_coordinator_alerts"]);
        await RegisterAndClaimPushSubscription(
            coordinatorSession,
            "install-coordinator-b",
            "https://push.example.test/subscriptions/coordinator-b",
            ["orders_coordinator_alerts"]);
        await RegisterAndClaimPushSubscription(
            specialistSession,
            "install-specialist",
            "https://push.example.test/subscriptions/specialist",
            ["orders_coordinator_alerts"]);
        await RegisterAndClaimPushSubscription(
            workerSession,
            "install-worker",
            "https://push.example.test/subscriptions/worker",
            ["orders_coordinator_alerts"]);
        await RegisterAndClaimPushSubscription(
            partnerSession,
            "install-partner",
            "https://push.example.test/subscriptions/partner",
            ["orders_coordinator_alerts"]);
        await RegisterAndClaimPushSubscription(
            outsiderCoordinatorSession,
            "install-outsider-coordinator",
            "https://push.example.test/subscriptions/outsider-coordinator",
            ["orders_coordinator_alerts"]);

        var created = await CreateCoordinatorPwaTestOrder(
            specialistSession.Client,
            seeded,
            "Poznan, ul. Pushowa 11",
            "SAP-PWA-COORD-03",
            "2026-03-20");

        var submit = await specialistSession.Client.PostAsync(
            $"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData",
            content: null);
        Assert.Equal(HttpStatusCode.OK, submit.StatusCode);

        var attemptsAfterSubmit = GetWebPushAttempts();
        Assert.Contains(attemptsAfterSubmit, x =>
            x.Endpoint == "https://push.example.test/subscriptions/coordinator-a"
            && x.Title == "Nowe zlecenie"
            && x.Body == "Otworz Remodul, aby zobaczyc szczegoly."
            && x.Url == $"/tasks/{created.OrderId}?event=new-order"
            && x.Data.TryGetValue("eventKind", out var eventKind)
            && eventKind == "NewOrder");
        Assert.Contains(attemptsAfterSubmit, x => x.Endpoint == "https://push.example.test/subscriptions/coordinator-b");
        Assert.DoesNotContain(attemptsAfterSubmit, x => x.Endpoint == "https://push.example.test/subscriptions/specialist");
        Assert.DoesNotContain(attemptsAfterSubmit, x => x.Endpoint == "https://push.example.test/subscriptions/worker");
        Assert.DoesNotContain(attemptsAfterSubmit, x => x.Endpoint == "https://push.example.test/subscriptions/partner");
        Assert.DoesNotContain(attemptsAfterSubmit, x => x.Endpoint == "https://push.example.test/subscriptions/outsider-coordinator");
        Assert.All(attemptsAfterSubmit, x =>
        {
            Assert.DoesNotContain(created.OrderNumber, x.Title, StringComparison.Ordinal);
            Assert.DoesNotContain(created.OrderNumber, x.Body, StringComparison.Ordinal);
            Assert.DoesNotContain("Poznan", x.Title, StringComparison.Ordinal);
            Assert.DoesNotContain("Poznan", x.Body, StringComparison.Ordinal);
        });

        var cancel = await specialistSession.Client.PostAsync(
            $"/api/orders-v2/orders/{created.OrderId}/transitions/CancelOrder",
            content: null);
        Assert.Equal(HttpStatusCode.OK, cancel.StatusCode);

        var attemptsAfterCancel = GetWebPushAttempts();
        Assert.Contains(attemptsAfterCancel, x =>
            x.Endpoint == "https://push.example.test/subscriptions/coordinator-a"
            && x.Title == "Rezygnacja z zlecenia przez specjaliste"
            && x.Url == $"/tasks/{created.OrderId}?event=specialist-resigned"
            && x.Data.TryGetValue("eventKind", out var eventKind)
            && eventKind == "SpecialistResigned");
        Assert.Equal(4, attemptsAfterCancel.Count(x =>
            x.Endpoint is "https://push.example.test/subscriptions/coordinator-a"
                or "https://push.example.test/subscriptions/coordinator-b"));
        Assert.DoesNotContain(attemptsAfterCancel, x => x.Endpoint == "https://push.example.test/subscriptions/specialist");
        Assert.DoesNotContain(attemptsAfterCancel, x => x.Endpoint == "https://push.example.test/subscriptions/worker");
        Assert.DoesNotContain(attemptsAfterCancel, x => x.Endpoint == "https://push.example.test/subscriptions/partner");
        Assert.DoesNotContain(attemptsAfterCancel, x => x.Endpoint == "https://push.example.test/subscriptions/outsider-coordinator");
    }

    [Fact]
    public async Task Partner_order_action_push_is_sent_after_submit_minimum_data_not_draft_create()
    {
        await ResetTestState();
        ResetWebPushAttempts();
        var seeded = await SeedOrdersV2Fixture();

        using var specialistSession = await LoginSession(seeded.SpecialistLogin, "HASLO2");
        using var partnerSession = await LoginSession(seeded.PartnerLogin, "HASLO-PARTNER");
        using var workerSession = await LoginSession(seeded.WorkerLogin, "HASLO6");

        await RegisterAndClaimPushSubscription(
            partnerSession,
            "install-partner-action",
            "https://push.example.test/subscriptions/partner-action",
            ["orders_partner_actions"]);
        await RegisterAndClaimPushSubscription(
            workerSession,
            "install-worker-partner-channel",
            "https://push.example.test/subscriptions/worker-partner-channel",
            ["orders_partner_actions"]);

        var created = await CreateCoordinatorPwaTestOrder(
            specialistSession.Client,
            seeded,
            "Gdansk, ul. Partnera 21",
            "SAP-PWA-PARTNER-01",
            "2026-03-22");

        Assert.Empty(GetWebPushAttempts());

        var submit = await specialistSession.Client.PostAsync(
            $"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData",
            content: null);
        Assert.Equal(HttpStatusCode.OK, submit.StatusCode);

        var attempts = GetWebPushAttempts();
        var partnerAttempt = Assert.Single(attempts);
        Assert.Equal("https://push.example.test/subscriptions/partner-action", partnerAttempt.Endpoint);
        Assert.Equal("Nowe zlecenie do obslugi", partnerAttempt.Title);
        Assert.Equal("Otworz Remodul, aby zobaczyc szczegoly.", partnerAttempt.Body);
        Assert.Equal($"/tasks/{created.OrderId}", partnerAttempt.Url);
        Assert.Equal($"order-{created.OrderId:D}-orders_partner_actions-PartnerNewOrder", partnerAttempt.Tag);
        Assert.Equal("order_action_required", partnerAttempt.Data["kind"]);
        Assert.Equal("orders_partner_actions", partnerAttempt.Data["channel"]);
        Assert.Equal("PartnerNewOrder", partnerAttempt.Data["eventKind"]);
        Assert.Equal(created.OrderId.ToString("D"), partnerAttempt.Data["orderId"]);
        Assert.True(partnerAttempt.Data.ContainsKey("version"));
        Assert.DoesNotContain(created.OrderNumber, partnerAttempt.Title, StringComparison.Ordinal);
        Assert.DoesNotContain(created.OrderNumber, partnerAttempt.Body, StringComparison.Ordinal);
        Assert.DoesNotContain("Gdansk", partnerAttempt.Title, StringComparison.Ordinal);
        Assert.DoesNotContain("Gdansk", partnerAttempt.Body, StringComparison.Ordinal);
    }

    private async Task<OrderV2StateResponse> CreateCoordinatorPwaTestOrder(
        HttpClient specialistClient,
        SeededOrdersV2Fixture seeded,
        string location,
        string sapNumber,
        string executionDate)
    {
        await EnsureActiveContract(
            seeded,
            templateDayOfWeek: (int)DateOnly.Parse(executionDate).DayOfWeek,
            leadTimeDays: 7);

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location,
            sapNumber,
            executionDate,
        });
        var createBody = await createResponse.Content.ReadAsStringAsync();
        Assert.True(
            createResponse.StatusCode == HttpStatusCode.Created,
            $"Expected Created but got {createResponse.StatusCode}: {createBody}");

        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);
        return created;
    }

    private async Task RegisterAndClaimPushSubscription(
        AuthenticatedTestSession session,
        string installationId,
        string endpoint,
        IReadOnlyList<string> channels)
    {
        var registerResponse = await session.Client.PutAsJsonAsync(
            $"/api/notifications/web-push/subscriptions/{installationId}",
            new
            {
                endpoint,
                expirationTime = (string?)null,
                keys = new { p256dh = "key-p256dh", auth = "key-auth" },
                channels,
            });
        Assert.Equal(HttpStatusCode.NoContent, registerResponse.StatusCode);

        var claimResponse = await session.Client.PostAsync(
            $"/api/notifications/web-push/subscriptions/{installationId}/claim",
            content: null);
        Assert.Equal(HttpStatusCode.NoContent, claimResponse.StatusCode);
    }

    private void ResetWebPushAttempts()
    {
        using var scope = _fixture.Factory.Services.CreateScope();
        var sender = scope.ServiceProvider.GetRequiredService<InMemoryWebPushDeliveryClient>();
        sender.Reset();
    }

    private IReadOnlyList<InMemoryWebPushAttempt> GetWebPushAttempts()
    {
        using var scope = _fixture.Factory.Services.CreateScope();
        var sender = scope.ServiceProvider.GetRequiredService<InMemoryWebPushDeliveryClient>();
        return sender.Attempts;
    }

    private static void AssertDoesNotExposeCoordinatorAlertActor(JsonNode? node)
    {
        if (node is null)
            return;

        if (node is JsonObject obj)
        {
            Assert.DoesNotContain(obj, property => property.Key.Contains("actor", StringComparison.OrdinalIgnoreCase));
            foreach (var child in obj)
                AssertDoesNotExposeCoordinatorAlertActor(child.Value);
        }

        if (node is JsonArray array)
        {
            foreach (var child in array)
                AssertDoesNotExposeCoordinatorAlertActor(child);
        }
    }

    private static readonly JsonSerializerOptions CoordinatorPwaJsonOptions = new(JsonSerializerDefaults.Web);

    private sealed record CoordinatorPwaTasksResponse(
        List<CoordinatorPwaAlertItemResponse> Alerts,
        List<CoordinatorPwaTaskListItemResponse> Active);

    private sealed record CoordinatorPwaAlertItemResponse(
        Guid OrderId,
        string OrderNumber,
        string EventKind,
        string EventLabel,
        string Location,
        DateTimeOffset OccurredAt);

    private sealed record CoordinatorPwaTaskListItemResponse(
        Guid OrderId,
        string OrderNumber,
        string Location,
        string ExecutionDate,
        string BusinessStatus);

    private sealed record CoordinatorPwaTaskDetailsResponse(
        Guid OrderId,
        string OrderNumber,
        string Location,
        string ExecutionDate,
        string BusinessStatus,
        CoordinatorPwaAlertItemResponse? LatestAlert);
}
