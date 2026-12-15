using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Application.UnitTests;

internal static class ForemanWorkflowTestData
{
    internal static readonly Guid OrderId = Guid.Parse("aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa");
    internal static readonly Guid ContractorAccountId = Guid.Parse("cccccccc-cccc-cccc-cccc-cccccccccccc");
    internal static readonly Guid ClientAccountId = Guid.Parse("dddddddd-dddd-dddd-dddd-dddddddddddd");

    internal static readonly OrdersActorContext ForemanActor = new(
        Guid.Parse("bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"),
        OrdersRole.Podwykonawca,
        ContractorAccountId);

    internal static readonly OrdersActorContext CoordinatorActor = new(
        Guid.Parse("eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee"),
        OrdersRole.Koordynator,
        ContractorAccountId);

    internal static readonly OrdersActorContext PartnerActor = new(
        Guid.Parse("ffffffff-ffff-ffff-ffff-ffffffffffff"),
        OrdersRole.Partner,
        ClientAccountId);

    internal static ForemanOrderCommandScope ActiveOrder(Guid? orderId = null)
        => new(
            orderId ?? OrderId,
            ClientAccountId,
            ContractorAccountId,
            PartnerActor.AccountId,
            OrderStatusMapper.ToWire(OrderStatus.WRealizacji));
}

internal sealed class FakeOrderForemanCommandStore : IOrderForemanCommandStore
{
    public ForemanOrderCommandScope? Order { get; set; } = ForemanWorkflowTestData.ActiveOrder();
    public Dictionary<Guid, ForemanOrderCommandScope> Orders { get; } = [];
    public OrderForemanWorkflowState WorkflowState { get; set; } = OrderForemanWorkflowStateMachine.CreateDefault();
    public bool IsInActorScope { get; set; } = true;
    public int SaveChangesCalls { get; private set; }
    public List<Guid> ScopeCheckOrderIds { get; } = [];
    public List<(Guid OrderId, OrderForemanWorkflowState State)> AppliedWorkflowStates { get; } = [];

    public Task<ForemanOrderCommandScope?> LoadOrder(Guid orderId, CancellationToken ct)
    {
        if (Orders.Count > 0)
            return Task.FromResult(Orders.GetValueOrDefault(orderId));

        return Task.FromResult(Order?.OrderId == orderId ? Order : null);
    }

    public Task<bool> IsOrderInActorScope(OrdersActorContext actor, Guid orderId, CancellationToken ct)
    {
        ScopeCheckOrderIds.Add(orderId);
        return Task.FromResult(IsInActorScope);
    }

    public Task<OrderForemanWorkflowState> GetWorkflowState(Guid orderId, CancellationToken ct)
        => Task.FromResult(WorkflowState);

    public void ApplyWorkflowState(Guid orderId, OrderForemanWorkflowState state, DateTimeOffset updatedAt)
    {
        WorkflowState = state;
        AppliedWorkflowStates.Add((orderId, state));
    }

    public Task SaveChanges(CancellationToken ct)
    {
        SaveChangesCalls++;
        return Task.CompletedTask;
    }
}

internal sealed class FakeOrderForemanHistoryStore : IOrderForemanHistoryStore
{
    public List<ForemanHistoryAppend> Appends { get; } = [];
    public Guid LastAppendId { get; private set; }
    public HashSet<(Guid OrderId, ForemanHistoryEventKind EventKind)> ExistingEvents { get; } = [];
    public HashSet<(Guid OrderId, ForemanHistoryEventKind EventKind, string MutationId)> ExistingMutations { get; } = [];
    public HashSet<(Guid OrderId, ForemanHistoryEventKind EventKind, string MediaId)> ExistingMediaIds { get; } = [];
    public HashSet<(Guid OrderId, ForemanHistoryEventKind EventKind, string RequestId)> ExistingRequests { get; } = [];
    public Dictionary<(Guid OrderId, ForemanHistoryEventKind EventKind, string MutationId), string?> PayloadByMutation { get; } = [];
    public Dictionary<(Guid OrderId, ForemanHistoryEventKind EventKind, string MediaId), string?> LatestPayloadByMediaId { get; } = [];
    public Dictionary<(Guid OrderId, ForemanHistoryEventKind EventKind), string?> LatestPayloadByEvent { get; } = [];
    public Dictionary<(Guid OrderId, ForemanHistoryEventKind EventKind), List<ForemanHistoryPayloadEntry>> Payloads { get; } = [];
    public List<(Guid OrderId, ForemanHistoryEventKind EventKind, string RequestId)> RequestLookups { get; } = [];

    public Guid Append(ForemanHistoryAppend entry)
    {
        Appends.Add(entry);
        LastAppendId = Guid.NewGuid();
        return LastAppendId;
    }

    public Task<bool> Exists(Guid orderId, ForemanHistoryEventKind eventKind, CancellationToken ct)
        => Task.FromResult(ExistingEvents.Contains((orderId, eventKind)));

    public Task<int> Count(Guid orderId, ForemanHistoryEventKind eventKind, CancellationToken ct)
        => Task.FromResult(ExistingEvents.Contains((orderId, eventKind)) ? 1 : 0);

    public Task<bool> ExistsByMutation(Guid orderId, ForemanHistoryEventKind eventKind, string mutationId, CancellationToken ct)
        => Task.FromResult(ExistingMutations.Contains((orderId, eventKind, mutationId)));

    public Task<bool> ExistsByMediaId(Guid orderId, ForemanHistoryEventKind eventKind, string mediaId, CancellationToken ct)
        => Task.FromResult(ExistingMediaIds.Contains((orderId, eventKind, mediaId)));

    public Task<bool> ExistsByRequestId(Guid orderId, ForemanHistoryEventKind eventKind, string requestId, CancellationToken ct)
    {
        RequestLookups.Add((orderId, eventKind, requestId));
        return Task.FromResult(ExistingRequests.Contains((orderId, eventKind, requestId)));
    }

    public Task<string?> FindPayloadByMutation(Guid orderId, ForemanHistoryEventKind eventKind, string mutationId, CancellationToken ct)
        => Task.FromResult(PayloadByMutation.GetValueOrDefault((orderId, eventKind, mutationId)));

    public Task<string?> FindLatestPayload(Guid orderId, ForemanHistoryEventKind eventKind, CancellationToken ct)
        => Task.FromResult(LatestPayloadByEvent.GetValueOrDefault((orderId, eventKind)));

    public Task<string?> FindLatestPayloadByMediaId(Guid orderId, ForemanHistoryEventKind eventKind, string mediaId, CancellationToken ct)
        => Task.FromResult(LatestPayloadByMediaId.GetValueOrDefault((orderId, eventKind, mediaId)));

    public Task<IReadOnlyList<ForemanHistoryPayloadEntry>> FindPayloads(Guid orderId, ForemanHistoryEventKind eventKind, CancellationToken ct)
        => Task.FromResult<IReadOnlyList<ForemanHistoryPayloadEntry>>(
            Payloads.GetValueOrDefault((orderId, eventKind)) ?? []);

    public Task<IReadOnlyList<ForemanHistoryEventPayloadEntry>> FindEventPayloads(
        Guid orderId,
        IReadOnlyCollection<ForemanHistoryEventKind> eventKinds,
        CancellationToken ct)
        => Task.FromResult<IReadOnlyList<ForemanHistoryEventPayloadEntry>>([]);

    public Task<IReadOnlyList<ForemanHistoryOrderEventPayloadEntry>> FindEventPayloads(
        IReadOnlyCollection<Guid> orderIds,
        ForemanHistoryEventKind eventKind,
        CancellationToken ct)
        => Task.FromResult<IReadOnlyList<ForemanHistoryOrderEventPayloadEntry>>([]);

    public Task<ForemanHistoryEventPayloadEntry?> FindLatestEventPayload(
        Guid orderId,
        IReadOnlyCollection<ForemanHistoryEventKind> eventKinds,
        CancellationToken ct)
        => Task.FromResult<ForemanHistoryEventPayloadEntry?>(null);

    public Task<IReadOnlyDictionary<Guid, int>> CountByOrderIds(
        IReadOnlyCollection<Guid> orderIds,
        ForemanHistoryEventKind eventKind,
        CancellationToken ct)
        => Task.FromResult<IReadOnlyDictionary<Guid, int>>(new Dictionary<Guid, int>());

    public Task<IReadOnlyList<ForemanHistoryPayloadEntry>> FindPayloadsByObjectId(
        Guid orderId,
        ForemanHistoryEventKind eventKind,
        string objectId,
        CancellationToken ct)
        => Task.FromResult<IReadOnlyList<ForemanHistoryPayloadEntry>>([]);
}

internal sealed class FakeOrderForemanMediaReadPort : IOrderForemanMediaReadPort
{
    public List<ForemanCompletedMediaSnapshot> ActiveCompletedMedia { get; } = [];

    public Task<IReadOnlyList<ForemanCompletedMediaSnapshot>> LoadActiveCompletedMedia(Guid orderId, CancellationToken ct)
        => Task.FromResult<IReadOnlyList<ForemanCompletedMediaSnapshot>>(ActiveCompletedMedia);
}

internal sealed class FakeOrderForemanActionNotificationPort : IOrderForemanActionNotificationPort
{
    public List<(Guid OrderId, Guid HistoryEntryId, string Flow)> PartnerReviewPending { get; } = [];
    public List<(Guid OrderId, Guid HistoryEntryId, string Flow, string Decision)> ForemanDecisions { get; } = [];
    public List<(Guid OrderId, Guid HistoryEntryId)> WarehousemanReceiptReady { get; } = [];
    public List<(Guid OrderId, Guid HistoryEntryId)> PartnerProtocolToSign { get; } = [];

    public Task NotifyPartnerBeforeReviewPending(Guid orderId, Guid historyEntryId, CancellationToken ct)
    {
        PartnerReviewPending.Add((orderId, historyEntryId, "before"));
        return Task.CompletedTask;
    }

    public Task NotifyPartnerAfterReviewPending(Guid orderId, Guid historyEntryId, CancellationToken ct)
    {
        PartnerReviewPending.Add((orderId, historyEntryId, "after"));
        return Task.CompletedTask;
    }

    public Task NotifyForemanBeforeDecision(Guid orderId, Guid historyEntryId, string decision, CancellationToken ct)
    {
        ForemanDecisions.Add((orderId, historyEntryId, "before", decision));
        return Task.CompletedTask;
    }

    public Task NotifyForemanAfterDecision(Guid orderId, Guid historyEntryId, string decision, CancellationToken ct)
    {
        ForemanDecisions.Add((orderId, historyEntryId, "after", decision));
        return Task.CompletedTask;
    }

    public Task NotifyWarehousemanReceiptReady(Guid orderId, Guid historyEntryId, CancellationToken ct)
    {
        WarehousemanReceiptReady.Add((orderId, historyEntryId));
        return Task.CompletedTask;
    }

    public Task NotifyPartnerProtocolToSign(Guid orderId, Guid historyEntryId, CancellationToken ct)
    {
        PartnerProtocolToSign.Add((orderId, historyEntryId));
        return Task.CompletedTask;
    }
}
