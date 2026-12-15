using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class OrdersRealtimeNotificationFactory(
    DbContext db,
    OrderWorkDocumentationSnapshotService workDocumentationSnapshotService,
    IOrderAudienceResolver orderAudienceResolver,
    ILogger<OrdersRealtimeNotificationFactory> logger)
{
    private readonly DbContext _db = db;
    private readonly OrderWorkDocumentationSnapshotService _workDocumentationSnapshotService = workDocumentationSnapshotService;
    private readonly IOrderAudienceResolver _orderAudienceResolver = orderAudienceResolver;
    private readonly ILogger<OrdersRealtimeNotificationFactory> _logger = logger;

    public async Task<OrdersRealtimeNotification> CreateWorkflowChanged(Guid orderId, CancellationToken ct)
    {
        var workflowVersion = await _db.Set<OrderV2ForemanWorkflowStateEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == orderId)
            .Select(x => (long?)x.Version)
            .SingleOrDefaultAsync(ct);

        return await Create(orderId, OrdersRealtimeChangeKinds.Workflow, workflowVersion, workDocumentationFingerprint: null, ct);
    }

    public async Task<OrdersRealtimeNotification> CreateWorkDocumentationChanged(Guid orderId, string changeKind, CancellationToken ct)
    {
        var snapshot = await _workDocumentationSnapshotService.Build(orderId, ct);
        return await Create(orderId, changeKind, workflowVersion: null, snapshot?.Fingerprint, ct);
    }

    public Task<OrdersRealtimeNotification> CreateModernizationProtocolChanged(Guid orderId, CancellationToken ct)
        => Create(
            orderId,
            OrdersRealtimeChangeKinds.ModernizationProtocol,
            workflowVersion: null,
            workDocumentationFingerprint: null,
            ct);

    private async Task<OrdersRealtimeNotification> Create(
        Guid orderId,
        string changeKind,
        long? workflowVersion,
        string? workDocumentationFingerprint,
        CancellationToken ct)
    {
        var audienceAccountIds = await ResolveAudienceBestEffort(orderId, ct);
        return new OrdersRealtimeNotification(
            0,
            orderId,
            changeKind,
            workflowVersion,
            workDocumentationFingerprint,
            DateTimeOffset.UtcNow.ToString("O"),
            audienceAccountIds);
    }

    // Best-effort: audience is live-routing data, not a correctness invariant. If it cannot be resolved
    // (e.g. a transient cross-module IAM read failure) we still emit the event with an empty audience so
    // the surrounding mutation transaction commits; clients converge via the scope-based resync endpoint.
    private async Task<IReadOnlyList<Guid>> ResolveAudienceBestEffort(Guid orderId, CancellationToken ct)
    {
        try
        {
            return await _orderAudienceResolver.ResolveAudienceAccountIds(orderId, ct);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Failed to resolve realtime audience for order {OrderId}; emitting with empty audience.", orderId);
            return [];
        }
    }
}
