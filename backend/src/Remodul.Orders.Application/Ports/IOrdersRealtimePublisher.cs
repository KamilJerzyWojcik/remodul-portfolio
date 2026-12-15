using System.Text.Json.Serialization;
using Remodul.Orders.Application.UseCases.Common;

namespace Remodul.Orders.Application.Ports;

public interface IOrdersRealtimePublisher
{
    Task PublishOrderChanged(OrdersRealtimeNotification notification, CancellationToken ct);
}

public interface IOrdersRealtimeLocalFanOut
{
    Task PublishOrderChanged(OrdersRealtimeNotification notification, CancellationToken ct);
}

public interface IOrdersRealtimeEventStore
{
    Task<OrdersRealtimeNotification> Append(OrdersRealtimeNotification notification, CancellationToken ct);

    Task<long> GetLatestEventId(CancellationToken ct);

    Task<IReadOnlyList<OrdersRealtimeNotification>> ListAfter(
        long afterEventId,
        int take,
        CancellationToken ct);

    Task<IReadOnlyList<OrdersRealtimeNotification>> ListVisibleForActor(
        OrdersActorContext actor,
        long afterEventId,
        int take,
        CancellationToken ct);
}

public sealed record OrdersRealtimeNotification(
    long EventId,
    Guid OrderId,
    string ChangeKind,
    long? WorkflowVersion,
    string? WorkDocumentationFingerprint,
    string OccurredAtUtc,
    // Server-only routing data: never serialized to clients (SignalR) or the REST catch-up response,
    // so participant account ids are not leaked across the wire.
    [property: JsonIgnore] IReadOnlyList<Guid> AudienceAccountIds)
{
    public OrdersRealtimeNotification(
        long EventId,
        Guid OrderId,
        string ChangeKind,
        long? WorkflowVersion,
        string? WorkDocumentationFingerprint,
        string OccurredAtUtc)
        : this(
            EventId,
            OrderId,
            ChangeKind,
            WorkflowVersion,
            WorkDocumentationFingerprint,
            OccurredAtUtc,
            [])
    {
    }
}

public static class OrdersRealtimeChangeKinds
{
    public const string Workflow = "workflow";
    public const string WorkDocumentationPdf = "work_documentation_pdf";
    public const string WorkDocumentationApproval = "work_documentation_approval";
    public const string ModernizationProtocol = "modernization_protocol";
}
