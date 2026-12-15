using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Application.Ports;

public interface IOrderForemanHistoryStore
{
    Guid Append(ForemanHistoryAppend entry);

    Task<bool> Exists(
        Guid orderId,
        ForemanHistoryEventKind eventKind,
        CancellationToken ct);

    Task<int> Count(
        Guid orderId,
        ForemanHistoryEventKind eventKind,
        CancellationToken ct);

    Task<bool> ExistsByMutation(
        Guid orderId,
        ForemanHistoryEventKind eventKind,
        string mutationId,
        CancellationToken ct);

    Task<bool> ExistsByMediaId(
        Guid orderId,
        ForemanHistoryEventKind eventKind,
        string mediaId,
        CancellationToken ct);

    Task<bool> ExistsByRequestId(
        Guid orderId,
        ForemanHistoryEventKind eventKind,
        string requestId,
        CancellationToken ct);

    Task<string?> FindPayloadByMutation(
        Guid orderId,
        ForemanHistoryEventKind eventKind,
        string mutationId,
        CancellationToken ct);

    Task<string?> FindLatestPayload(
        Guid orderId,
        ForemanHistoryEventKind eventKind,
        CancellationToken ct);

    Task<string?> FindLatestPayloadByMediaId(
        Guid orderId,
        ForemanHistoryEventKind eventKind,
        string mediaId,
        CancellationToken ct);

    Task<IReadOnlyList<ForemanHistoryPayloadEntry>> FindPayloads(
        Guid orderId,
        ForemanHistoryEventKind eventKind,
        CancellationToken ct);

    Task<IReadOnlyList<ForemanHistoryEventPayloadEntry>> FindEventPayloads(
        Guid orderId,
        IReadOnlyCollection<ForemanHistoryEventKind> eventKinds,
        CancellationToken ct);

    Task<IReadOnlyList<ForemanHistoryOrderEventPayloadEntry>> FindEventPayloads(
        IReadOnlyCollection<Guid> orderIds,
        ForemanHistoryEventKind eventKind,
        CancellationToken ct);

    Task<ForemanHistoryEventPayloadEntry?> FindLatestEventPayload(
        Guid orderId,
        IReadOnlyCollection<ForemanHistoryEventKind> eventKinds,
        CancellationToken ct);

    Task<IReadOnlyDictionary<Guid, int>> CountByOrderIds(
        IReadOnlyCollection<Guid> orderIds,
        ForemanHistoryEventKind eventKind,
        CancellationToken ct);

    Task<IReadOnlyList<ForemanHistoryPayloadEntry>> FindPayloadsByObjectId(
        Guid orderId,
        ForemanHistoryEventKind eventKind,
        string objectId,
        CancellationToken ct);
}

public sealed record ForemanHistoryAppend(
    Guid OrderId,
    DateTimeOffset OccurredAt,
    ForemanHistoryEventKind EventKind,
    string ActorRole,
    Guid? ActorAccountId,
    string? PayloadJson);

public sealed record ForemanHistoryPayloadEntry(
    Guid Id,
    DateTimeOffset OccurredAt,
    string PayloadJson);

public sealed record ForemanHistoryEventPayloadEntry(
    Guid Id,
    DateTimeOffset OccurredAt,
    ForemanHistoryEventKind EventKind,
    string ActorRole,
    string? PayloadJson);

public sealed record ForemanHistoryOrderEventPayloadEntry(
    Guid Id,
    Guid OrderId,
    DateTimeOffset OccurredAt,
    ForemanHistoryEventKind EventKind,
    string ActorRole,
    string? PayloadJson);
