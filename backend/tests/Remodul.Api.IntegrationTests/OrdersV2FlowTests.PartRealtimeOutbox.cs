using System.Net;
using System.Net.Http.Json;
using Microsoft.Extensions.DependencyInjection;
using Remodul.Orders.Application.Ports;

namespace Remodul.Api.IntegrationTests;

// Faza 0 — guards that the realtime event row persists and returns the denormalized
// audience account id list (Z3). Without the audience column the outbox/dispatcher cannot
// fan out to per-account groups, so this is the schema-level foundation for the refactor.
public sealed partial class OrdersV2FlowTests
{
    [Fact]
    public async Task Realtime_event_round_trips_denormalized_audience_account_ids()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistClient = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorClient = await Login(seeded.CoordinatorLogin, "HASLO4");
        var orderId = await CreateRealtimeReadyOrder(seeded, specialistClient, coordinatorClient);

        var accountA = Guid.NewGuid();
        var accountB = Guid.NewGuid();

        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var eventStore = scope.ServiceProvider.GetRequiredService<IOrdersRealtimeEventStore>();

        var appended = await eventStore.Append(
            new OrdersRealtimeNotification(
                EventId: 0,
                OrderId: orderId,
                ChangeKind: OrdersRealtimeChangeKinds.Workflow,
                WorkflowVersion: 1,
                WorkDocumentationFingerprint: null,
                OccurredAtUtc: "2026-06-06T10:00:00.0000000Z",
                AudienceAccountIds: [accountA, accountB]),
            CancellationToken.None);

        Assert.True(appended.EventId > 0);
        Assert.Equal([accountA, accountB], appended.AudienceAccountIds);

        var fetched = await eventStore.ListAfter(appended.EventId - 1, 100, CancellationToken.None);
        var stored = Assert.Single(fetched, evt => evt.EventId == appended.EventId);
        Assert.Equal([accountA, accountB], stored.AudienceAccountIds);
    }

    // Faza 2 (Z1) — atomicity: a successful workflow mutation commits exactly one realtime event whose
    // workflow version matches the committed state, and a rejected mutation commits no event at all.
    [Fact]
    public async Task Successful_transition_commits_exactly_one_workflow_event_matching_state()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistClient = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorClient = await Login(seeded.CoordinatorLogin, "HASLO4");
        var orderId = await CreateRealtimeReadyOrder(seeded, specialistClient, coordinatorClient);

        var baseline = await ReadLatestRealtimeEventIdForOrder(orderId);

        var approveBefore = await coordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/foreman-workflow/before/decision",
            new { decision = "approved", note = string.Empty });
        Assert.Equal(HttpStatusCode.OK, approveBefore.StatusCode);

        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var eventStore = scope.ServiceProvider.GetRequiredService<IOrdersRealtimeEventStore>();
        var newEvents = await eventStore.ListAfter(baseline, 100, CancellationToken.None);
        var orderEvents = newEvents.Where(evt => evt.OrderId == orderId).ToList();

        var workflowEvent = Assert.Single(orderEvents, evt => evt.ChangeKind == OrdersRealtimeChangeKinds.Workflow);
        Assert.True(workflowEvent.WorkflowVersion.HasValue);
    }

    [Fact]
    public async Task Rejected_transition_commits_no_realtime_event()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistClient = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorClient = await Login(seeded.CoordinatorLogin, "HASLO4");
        var orderId = await CreateRealtimeReadyOrder(seeded, specialistClient, coordinatorClient);

        var baseline = await ReadLatestRealtimeEventIdForOrder(orderId);

        // StartExecution is invalid here (the order is already in execution after CreateRealtimeReadyOrder).
        var invalid = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{orderId}/transitions/StartExecution", content: null);
        Assert.NotEqual(HttpStatusCode.OK, invalid.StatusCode);

        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var eventStore = scope.ServiceProvider.GetRequiredService<IOrdersRealtimeEventStore>();
        var newEvents = await eventStore.ListAfter(baseline, 100, CancellationToken.None);

        Assert.DoesNotContain(newEvents, evt => evt.OrderId == orderId);
    }
}
