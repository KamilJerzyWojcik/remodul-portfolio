using System.Globalization;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class OrdersRealtimeEventStore(
    DbContext db,
    OrdersReadScopeService ordersReadScopeService) : IOrdersRealtimeEventStore
{
    private readonly DbContext _db = db;
    private readonly OrdersReadScopeService _ordersReadScopeService = ordersReadScopeService;

    public async Task<OrdersRealtimeNotification> Append(OrdersRealtimeNotification notification, CancellationToken ct)
    {
        if (notification.EventId > 0)
            return notification;

        var occurredAtUtc = ParseOccurredAtUtc(notification.OccurredAtUtc);
        var entity = new OrderV2RealtimeEventEntity
        {
            OrderId = notification.OrderId,
            ChangeKind = notification.ChangeKind,
            WorkflowVersion = notification.WorkflowVersion,
            WorkDocumentationFingerprint = notification.WorkDocumentationFingerprint,
            OccurredAtUtc = occurredAtUtc,
            AudienceAccountIdsJson = SerializeAudience(notification.AudienceAccountIds),
        };

        _db.Set<OrderV2RealtimeEventEntity>().Add(entity);
        await _db.SaveChangesAsync(ct);

        return MapNotification(entity);
    }

    public async Task<long> GetLatestEventId(CancellationToken ct)
        => await _db.Set<OrderV2RealtimeEventEntity>()
            .AsNoTracking()
            .MaxAsync(realtimeEvent => (long?)realtimeEvent.Id, ct)
            ?? 0;

    public async Task<IReadOnlyList<OrdersRealtimeNotification>> ListAfter(
        long afterEventId,
        int take,
        CancellationToken ct)
    {
        var events = await _db.Set<OrderV2RealtimeEventEntity>()
            .AsNoTracking()
            .Where(realtimeEvent => realtimeEvent.Id > afterEventId)
            .OrderBy(realtimeEvent => realtimeEvent.Id)
            .Take(take)
            .ToListAsync(ct);

        return events.Select(MapNotification).ToList();
    }

    public async Task<IReadOnlyList<OrdersRealtimeNotification>> ListVisibleForActor(
        OrdersActorContext actor,
        long afterEventId,
        int take,
        CancellationToken ct)
    {
        var scopedOrders = await _ordersReadScopeService.BuildScopedOrdersQuery(actor, ct);

        var events = await (
                from realtimeEvent in _db.Set<OrderV2RealtimeEventEntity>().AsNoTracking()
                join order in scopedOrders on realtimeEvent.OrderId equals order.Id
                where realtimeEvent.Id > afterEventId
                orderby realtimeEvent.Id
                select realtimeEvent)
            .Take(take)
            .ToListAsync(ct);

        return events.Select(MapNotification).ToList();
    }

    private static OrdersRealtimeNotification MapNotification(OrderV2RealtimeEventEntity entity)
        => new(
            entity.Id,
            entity.OrderId,
            entity.ChangeKind,
            entity.WorkflowVersion,
            entity.WorkDocumentationFingerprint,
            entity.OccurredAtUtc.ToUniversalTime().ToString("O"),
            DeserializeAudience(entity.AudienceAccountIdsJson));

    private static string SerializeAudience(IReadOnlyList<Guid> audienceAccountIds)
        => audienceAccountIds.Count == 0
            ? "[]"
            : JsonSerializer.Serialize(audienceAccountIds);

    private static IReadOnlyList<Guid> DeserializeAudience(string? audienceAccountIdsJson)
    {
        if (string.IsNullOrWhiteSpace(audienceAccountIdsJson))
            return [];

        return JsonSerializer.Deserialize<List<Guid>>(audienceAccountIdsJson) ?? [];
    }

    private static DateTimeOffset ParseOccurredAtUtc(string occurredAtUtc)
        => DateTimeOffset.TryParse(
            occurredAtUtc,
            CultureInfo.InvariantCulture,
            DateTimeStyles.RoundtripKind,
            out var parsed)
            ? parsed.ToUniversalTime()
            : DateTimeOffset.UtcNow;
}
