using System.Security.Claims;
using Microsoft.AspNetCore.SignalR;
using Microsoft.AspNetCore.Http.Features;
using Remodul.Orders.Api;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Domain.Workflow;

namespace Remodul.Api.UnitTests;

public sealed class OrdersRealtimeHubTests
{
    [Fact]
    public async Task SubscribeWorkerInbox_adds_connection_to_worker_group_when_actor_maps_to_worker()
    {
        var accountId = Guid.NewGuid();
        var workerId = Guid.NewGuid();
        var groups = new RecordingGroupManager();
        var hub = new OrdersRealtimeHub(
            new StubAuthorizationService(CreateActor(accountId)),
            new AllowAllOrderScopeReader(),
            new StubOrdersRealtimeAudienceReadPort(workerId))
        {
            Context = new TestHubCallerContext(accountId),
            Groups = groups,
        };

        await hub.SubscribeWorkerInbox();

        Assert.Collection(
            groups.AddedGroups,
            entry =>
            {
                Assert.Equal("connection-1", entry.ConnectionId);
                Assert.Equal($"worker:{workerId:D}", entry.GroupName);
            });
    }

    [Fact]
    public async Task SubscribeWorkerInbox_throws_permission_denied_when_actor_has_no_worker_mapping()
    {
        var accountId = Guid.NewGuid();
        var hub = new OrdersRealtimeHub(
            new StubAuthorizationService(CreateActor(accountId)),
            new AllowAllOrderScopeReader(),
            new StubOrdersRealtimeAudienceReadPort(workerId: null))
        {
            Context = new TestHubCallerContext(accountId),
            Groups = new RecordingGroupManager(),
        };

        var error = await Assert.ThrowsAsync<HubException>(() => hub.SubscribeWorkerInbox());

        Assert.Equal("PERMISSION_DENIED", error.Message);
    }

    [Fact]
    public async Task SubscribeActorInbox_adds_connection_to_partner_group_when_actor_maps_to_partner_inbox()
    {
        var accountId = Guid.NewGuid();
        var groups = new RecordingGroupManager();
        var hub = new OrdersRealtimeHub(
            new StubAuthorizationService(CreatePartnerActor(accountId)),
            new AllowAllOrderScopeReader(),
            new StubOrdersRealtimeAudienceReadPort(actorInboxGroup: $"partner:{accountId:D}"))
        {
            Context = new TestHubCallerContext(accountId),
            Groups = groups,
        };

        await hub.SubscribeActorInbox();

        Assert.Collection(
            groups.AddedGroups,
            entry =>
            {
                Assert.Equal("connection-1", entry.ConnectionId);
                Assert.Equal($"partner:{accountId:D}", entry.GroupName);
            });
    }

    private static OrdersActorContext CreateActor(Guid accountId)
        => new(accountId, OrdersRole.Pracownik, accountId);

    private static OrdersActorContext CreatePartnerActor(Guid accountId)
        => new(accountId, OrdersRole.Partner, accountId);

    private sealed class StubAuthorizationService(OrdersActorContext? actor) : IOrdersCoreAuthorizationService
    {
        private readonly OrdersActorContext? _actor = actor;

        public Task<OrdersActorContext?> ResolveActor(Guid accountId, CancellationToken ct)
            => Task.FromResult(_actor);
    }

    private sealed class AllowAllOrderScopeReader : IOrderScopeReader
    {
        public Task<bool> IsOrderInActorScope(OrdersActorContext actor, Guid orderId, CancellationToken ct)
            => Task.FromResult(true);
    }

    private sealed class StubOrdersRealtimeAudienceReadPort(Guid? workerId = null, string? actorInboxGroup = null) : IOrdersRealtimeAudienceReadPort
    {
        private readonly Guid? _workerId = workerId;
        private readonly string? _actorInboxGroup = actorInboxGroup;

        public Task<Guid?> ResolveCurrentWorkerId(OrdersActorContext actor, CancellationToken ct)
            => Task.FromResult(_workerId);

        public Task<IReadOnlyList<Guid>> ListAssignedWorkerIds(Guid orderId, CancellationToken ct)
            => Task.FromResult<IReadOnlyList<Guid>>(_workerId is null ? [] : [_workerId.Value]);

        public Task<string?> ResolveCurrentActorInboxGroup(OrdersActorContext actor, CancellationToken ct)
            => Task.FromResult(_actorInboxGroup);

        public Task<IReadOnlyList<string>> ListActorInboxGroups(Guid orderId, CancellationToken ct)
            => Task.FromResult<IReadOnlyList<string>>(_actorInboxGroup is null ? [] : [_actorInboxGroup]);
    }

    private sealed class RecordingGroupManager : IGroupManager
    {
        public List<(string ConnectionId, string GroupName)> AddedGroups { get; } = [];

        public Task AddToGroupAsync(string connectionId, string groupName, CancellationToken cancellationToken = default)
        {
            AddedGroups.Add((connectionId, groupName));
            return Task.CompletedTask;
        }

        public Task RemoveFromGroupAsync(string connectionId, string groupName, CancellationToken cancellationToken = default)
            => Task.CompletedTask;
    }

    private sealed class TestHubCallerContext(Guid accountId) : HubCallerContext
    {
        private readonly ClaimsPrincipal _user = new(new ClaimsIdentity([new Claim("sub", accountId.ToString())], "test"));
        private readonly IDictionary<object, object?> _items = new Dictionary<object, object?>();

        public override string ConnectionId => "connection-1";

        public override string? UserIdentifier => accountId.ToString();

        public override ClaimsPrincipal? User => _user;

        public override IDictionary<object, object?> Items => _items;

        public override IFeatureCollection Features { get; } = new FeatureCollection();

        public override CancellationToken ConnectionAborted => CancellationToken.None;

        public override void Abort()
        {
        }
    }
}
