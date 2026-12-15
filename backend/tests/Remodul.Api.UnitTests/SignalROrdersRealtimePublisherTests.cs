using Microsoft.AspNetCore.SignalR;
using Remodul.Orders.Api;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Domain.Workflow;

namespace Remodul.Api.UnitTests;

public sealed class SignalROrdersRealtimePublisherTests
{
    [Fact]
    public async Task PublishOrderChanged_persists_event_then_signals_dispatcher()
    {
        var orderId = Guid.NewGuid();
        var eventStore = new StubOrdersRealtimeEventStore();
        var signal = new RecordingDispatchSignal();
        var publisher = new SignalROrdersRealtimePublisher(eventStore, signal);
        var notification = new OrdersRealtimeNotification(
            0,
            orderId,
            OrdersRealtimeChangeKinds.Workflow,
            WorkflowVersion: 7,
            WorkDocumentationFingerprint: null,
            OccurredAtUtc: "2026-03-19T10:00:00.0000000Z");

        await publisher.PublishOrderChanged(notification, CancellationToken.None);

        Assert.Equal(99, eventStore.AppendedNotification?.EventId);
        Assert.Equal(1, signal.SignalCount);
    }

    [Fact]
    public async Task LocalFanOut_fans_out_to_order_and_assigned_worker_groups()
    {
        var orderId = Guid.NewGuid();
        var workerA = Guid.NewGuid();
        var workerB = Guid.NewGuid();
        var partnerAccountId = Guid.NewGuid();
        var clients = new RecordingHubClients();
        var fanOut = new SignalROrdersRealtimeLocalFanOut(
            new RecordingHubContext(clients),
            new StubOrdersRealtimeAudienceReadPort([workerA, workerB], [$"partner:{partnerAccountId:D}"]));
        var notification = new OrdersRealtimeNotification(
            99,
            orderId,
            OrdersRealtimeChangeKinds.Workflow,
            WorkflowVersion: 7,
            WorkDocumentationFingerprint: null,
            OccurredAtUtc: "2026-03-19T10:00:00.0000000Z");

        await fanOut.PublishOrderChanged(notification, CancellationToken.None);

        Assert.Equal(
            [
                $"order:{orderId:D}",
                $"worker:{workerA:D}",
                $"worker:{workerB:D}",
                $"partner:{partnerAccountId:D}",
            ],
            clients.SentGroups);
        Assert.All(clients.SentNotifications, sentNotification => Assert.Equal(99, sentNotification.EventId));
    }

    [Fact]
    public async Task EventDrainer_publishes_new_events_and_advances_cursor()
    {
        var orderId = Guid.NewGuid();
        var events = new[]
        {
            new OrdersRealtimeNotification(12, orderId, OrdersRealtimeChangeKinds.Workflow, 1, null, "2026-03-19T10:00:00.0000000Z"),
            new OrdersRealtimeNotification(13, orderId, OrdersRealtimeChangeKinds.WorkDocumentationPdf, 1, "fp", "2026-03-19T10:00:01.0000000Z"),
        };
        var eventStore = new StubOrdersRealtimeEventStore(events);
        var fanOut = new RecordingLocalFanOut();
        var drainer = new OrdersRealtimeEventDrainer(eventStore, fanOut);

        var nextCursor = await drainer.PollOnce(11, 100, CancellationToken.None);

        Assert.Equal(13, nextCursor);
        Assert.Equal([12, 13], fanOut.SentNotifications.Select(notification => notification.EventId).ToArray());
    }

    private sealed class StubOrdersRealtimeEventStore(
        IReadOnlyList<OrdersRealtimeNotification>? events = null) : IOrdersRealtimeEventStore
    {
        private readonly IReadOnlyList<OrdersRealtimeNotification> _events = events ?? [];

        public OrdersRealtimeNotification? AppendedNotification { get; private set; }

        public Task<OrdersRealtimeNotification> Append(OrdersRealtimeNotification notification, CancellationToken ct)
        {
            AppendedNotification = notification with { EventId = 99 };
            return Task.FromResult(AppendedNotification);
        }

        public Task<long> GetLatestEventId(CancellationToken ct)
            => Task.FromResult(_events.Count == 0 ? 0 : _events.Max(realtimeEvent => realtimeEvent.EventId));

        public Task<IReadOnlyList<OrdersRealtimeNotification>> ListAfter(
            long afterEventId,
            int take,
            CancellationToken ct)
            => Task.FromResult<IReadOnlyList<OrdersRealtimeNotification>>(
                _events.Where(realtimeEvent => realtimeEvent.EventId > afterEventId)
                    .OrderBy(realtimeEvent => realtimeEvent.EventId)
                    .Take(take)
                    .ToList());

        public Task<IReadOnlyList<OrdersRealtimeNotification>> ListVisibleForActor(
            OrdersActorContext actor,
            long afterEventId,
            int take,
            CancellationToken ct)
            => Task.FromResult<IReadOnlyList<OrdersRealtimeNotification>>([]);
    }

    private sealed class RecordingDispatchSignal : IOrdersRealtimeDispatchSignal
    {
        public int SignalCount { get; private set; }

        public void Signal() => SignalCount++;
    }

    private sealed class RecordingLocalFanOut : IOrdersRealtimeLocalFanOut
    {
        public List<OrdersRealtimeNotification> SentNotifications { get; } = [];

        public Task PublishOrderChanged(OrdersRealtimeNotification notification, CancellationToken ct)
        {
            SentNotifications.Add(notification);
            return Task.CompletedTask;
        }
    }

    private sealed class StubOrdersRealtimeAudienceReadPort(
        IReadOnlyList<Guid> workerIds,
        IReadOnlyList<string> actorInboxGroups) : IOrdersRealtimeAudienceReadPort
    {
        private readonly IReadOnlyList<Guid> _workerIds = workerIds;
        private readonly IReadOnlyList<string> _actorInboxGroups = actorInboxGroups;

        public Task<Guid?> ResolveCurrentWorkerId(OrdersActorContext actor, CancellationToken ct)
            => Task.FromResult<Guid?>(null);

        public Task<IReadOnlyList<Guid>> ListAssignedWorkerIds(Guid orderId, CancellationToken ct)
            => Task.FromResult(_workerIds);

        public Task<string?> ResolveCurrentActorInboxGroup(OrdersActorContext actor, CancellationToken ct)
            => Task.FromResult<string?>(null);

        public Task<IReadOnlyList<string>> ListActorInboxGroups(Guid orderId, CancellationToken ct)
            => Task.FromResult(_actorInboxGroups);
    }

    private sealed class RecordingHubContext(RecordingHubClients clients) : IHubContext<OrdersRealtimeHub, IOrdersRealtimeClient>
    {
        public IHubClients<IOrdersRealtimeClient> Clients { get; } = clients;

        public IGroupManager Groups { get; } = new NoOpGroupManager();
    }

    private sealed class RecordingHubClients : IHubClients<IOrdersRealtimeClient>
    {
        public List<string> SentGroups { get; } = [];
        public List<OrdersRealtimeNotification> SentNotifications { get; } = [];

        public IOrdersRealtimeClient All => new NoOpOrdersRealtimeClient();

        public IOrdersRealtimeClient AllExcept(IReadOnlyList<string> excludedConnectionIds) => new NoOpOrdersRealtimeClient();

        public IOrdersRealtimeClient Client(string connectionId) => new NoOpOrdersRealtimeClient();

        public IOrdersRealtimeClient Clients(IReadOnlyList<string> connectionIds) => new NoOpOrdersRealtimeClient();

        public IOrdersRealtimeClient Group(string groupName)
            => new RecordingOrdersRealtimeClient(groupName, SentGroups, SentNotifications);

        public IOrdersRealtimeClient GroupExcept(string groupName, IReadOnlyList<string> excludedConnectionIds)
            => new RecordingOrdersRealtimeClient(groupName, SentGroups, SentNotifications);

        public IOrdersRealtimeClient Groups(IReadOnlyList<string> groupNames) => new NoOpOrdersRealtimeClient();

        public IOrdersRealtimeClient User(string userId) => new NoOpOrdersRealtimeClient();

        public IOrdersRealtimeClient Users(IReadOnlyList<string> userIds) => new NoOpOrdersRealtimeClient();
    }

    private sealed class RecordingOrdersRealtimeClient(
        string groupName,
        List<string> sentGroups,
        List<OrdersRealtimeNotification> sentNotifications) : IOrdersRealtimeClient
    {
        private readonly string _groupName = groupName;
        private readonly List<string> _sentGroups = sentGroups;
        private readonly List<OrdersRealtimeNotification> _sentNotifications = sentNotifications;

        public Task OrderChanged(OrdersRealtimeNotification notification)
        {
            _sentGroups.Add(_groupName);
            _sentNotifications.Add(notification);
            return Task.CompletedTask;
        }
    }

    private sealed class NoOpOrdersRealtimeClient : IOrdersRealtimeClient
    {
        public Task OrderChanged(OrdersRealtimeNotification notification) => Task.CompletedTask;
    }

    private sealed class NoOpGroupManager : IGroupManager
    {
        public Task AddToGroupAsync(string connectionId, string groupName, CancellationToken cancellationToken = default)
            => Task.CompletedTask;

        public Task RemoveFromGroupAsync(string connectionId, string groupName, CancellationToken cancellationToken = default)
            => Task.CompletedTask;
    }
}
