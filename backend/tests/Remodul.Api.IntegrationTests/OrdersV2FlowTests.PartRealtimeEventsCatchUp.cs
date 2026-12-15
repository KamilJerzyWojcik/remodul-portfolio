using System.Net;
using System.Net.Http.Json;

namespace Remodul.Api.IntegrationTests;

// Regression coverage for the realtime catch-up REST endpoint
// (`GET /api/orders-v2/realtime/events?afterEventId=0`).
//
// The original 20260421213613_OrdersRealtimeEvents migration was edited in place during
// the Protocol -> WorkDocumentation terminology refactor, leaving local/dev databases
// with the legacy "ProtocolFingerprint" column while the entity expected
// "WorkDocumentationFingerprint". As a result the catch-up SELECT joined to the actor
// read-scope failed with `42703 column r.WorkDocumentationFingerprint does not exist`.
//
// 20260524210000_Orders_RealtimeEvents_RenameProtocolFingerprint repairs the schema.
// These tests guard the live HTTP contract for every role that hits the endpoint on
// boot/visibility recovery in the PWA + web shells.
public sealed partial class OrdersV2FlowTests
{
    [Fact]
    public async Task Realtime_catch_up_returns_ok_with_empty_list_for_worker_when_no_events_visible()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        using var workerClient = await Login(seeded.WorkerLogin, "HASLO6");

        var response = await workerClient.GetAsync("/api/orders-v2/realtime/events?afterEventId=0");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var events = await response.Content.ReadFromJsonAsync<List<RealtimeEventDto>>();
        Assert.NotNull(events);
        Assert.Empty(events!);
    }

    [Fact]
    public async Task Realtime_catch_up_returns_ok_for_coordinator_after_workflow_change()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistClient = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorClient = await Login(seeded.CoordinatorLogin, "HASLO4");

        var orderId = await CreateRealtimeReadyOrder(seeded, specialistClient, coordinatorClient);

        var approveBefore = await coordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/foreman-workflow/before/decision",
            new { decision = "approved", note = string.Empty });
        Assert.Equal(HttpStatusCode.OK, approveBefore.StatusCode);

        var catchUp = await coordinatorClient.GetAsync("/api/orders-v2/realtime/events?afterEventId=0");

        Assert.Equal(HttpStatusCode.OK, catchUp.StatusCode);
        var events = await catchUp.Content.ReadFromJsonAsync<List<RealtimeEventDto>>();
        Assert.NotNull(events);
        Assert.NotEmpty(events!);
        Assert.Contains(events!, evt => evt.OrderId == orderId && evt.ChangeKind == "workflow");
    }

    [Fact]
    public async Task Realtime_catch_up_rejects_negative_after_event_id()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        using var workerClient = await Login(seeded.WorkerLogin, "HASLO6");

        var response = await workerClient.GetAsync("/api/orders-v2/realtime/events?afterEventId=-1");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    private sealed record RealtimeEventDto(
        long EventId,
        Guid OrderId,
        string ChangeKind,
        long? WorkflowVersion,
        string? WorkDocumentationFingerprint,
        string OccurredAtUtc);
}
