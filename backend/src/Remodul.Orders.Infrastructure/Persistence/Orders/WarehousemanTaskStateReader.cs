using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class WarehousemanTaskStateReader(DbContext db, DuringObjectTopologyReader duringObjectTopologyReader)
{
    private static readonly string[] ReceiptSlotOrder = ["front", "left", "right", "back", "nameplate"];

    private readonly DbContext _db = db;
    private readonly DuringObjectTopologyReader _duringObjectTopologyReader = duringObjectTopologyReader;

    public async Task<WarehousemanTaskAssignment?> GetCurrentAssignment(Guid orderId, CancellationToken ct)
    {
        var technicalEntry = await _db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == orderId && x.EventType == "TechnicalDataUpdated")
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .FirstOrDefaultAsync(ct);
        if (technicalEntry is null)
            return null;

        var payload = OrdersV2PayloadRules.ParsePayload(technicalEntry.PayloadJson);
        return new WarehousemanTaskAssignment(
            WarehouseTransportRequired: OrdersV2PayloadRules.ReadPayloadBool(payload, "warehouseTransportRequired"),
            WarehousemanId: OrdersV2PayloadRules.ReadPayloadGuid(payload, "warehousemanId"),
            AssignedAt: technicalEntry.OccurredAt);
    }

    public async Task<WarehousemanTaskSummary> GetTaskSummary(
        Guid orderId,
        Guid? warehousemanId,
        CancellationToken ct)
    {
        var objectStatuses = await GetReceiptSeriesStatuses(orderId, ct);
        var totalObjects = objectStatuses.Count;
        var completedObjects = objectStatuses.Values.Count(status => string.Equals(status, "complete", StringComparison.Ordinal));
        var assignment = await GetCurrentAssignment(orderId, ct);
        var completion = warehousemanId.HasValue && assignment?.WarehousemanId == warehousemanId
            ? await GetLatestCompletion(orderId, warehousemanId.Value, assignment.AssignedAt, ct)
            : null;
        var cancellation = warehousemanId.HasValue && assignment?.WarehousemanId == warehousemanId
            ? await GetLatestCancellation(orderId, warehousemanId.Value, assignment.AssignedAt, ct)
            : null;
        var isCancelled = cancellation is not null
                          && (completion is null || cancellation.OccurredAt >= completion.OccurredAt);
        var isCompleted = completion is not null && !isCancelled;
        var status = isCancelled
            ? "cancelled"
            : isCompleted
                ? "completed"
                : IsAssignedWarehousemanTaskWithoutActiveObjects(assignment, warehousemanId, totalObjects)
                    ? "not_required"
                    : "open";
        var canComplete = warehousemanId.HasValue
                          && assignment is not null
                          && assignment.WarehouseTransportRequired
                          && assignment.WarehousemanId == warehousemanId
                          && status == "open"
                          && totalObjects > 0
                          && completedObjects == totalObjects;

        return new WarehousemanTaskSummary(
            Status: status,
            CanComplete: canComplete,
            CompletedAt: completion?.OccurredAt.ToString("O"),
            CancelledAt: cancellation?.OccurredAt.ToString("O"),
            CompletedObjects: completedObjects,
            TotalObjects: totalObjects);
    }

    public async Task<HashSet<Guid>> GetWarehousemanReceiptNotRequiredObjectIds(Guid orderId, CancellationToken ct)
    {
        var topology = await _duringObjectTopologyReader.Read(orderId, ct);
        return topology.Objects
            .Where(item => item.WarehouseObjectId.HasValue && IsWarehousemanReceiptNotRequired(item))
            .Select(item => item.WarehouseObjectId!.Value)
            .ToHashSet();
    }

    public async Task<Dictionary<Guid, string>> GetReceiptSeriesStatuses(Guid orderId, CancellationToken ct)
    {
        var notRequiredWarehouseObjectIds = await GetWarehousemanReceiptNotRequiredObjectIds(orderId, ct);
        var objectIds = await _db.Set<OrderV2WarehouseDeliveryObjectEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == orderId && x.TransportToWarehouse)
            .OrderBy(x => x.Sequence)
            .ThenBy(x => x.CreatedAt)
            .Select(x => x.Id)
            .ToListAsync(ct);
        objectIds = objectIds
            .Where(objectId => !notRequiredWarehouseObjectIds.Contains(objectId))
            .ToList();

        var result = objectIds.ToDictionary(id => id, _ => "empty");
        if (objectIds.Count == 0)
            return result;

        var payloads = await _db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == orderId && x.EventType == "WarehousemanReceiptSlotSaved")
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .Select(x => x.PayloadJson)
            .ToListAsync(ct);

        var completedSlotsByObject = payloads
            .Select(payload => new
            {
                ObjectId = TryReadPayloadGuid(payload, "objectId"),
                SlotKey = TryReadPayloadString(payload, "slotKey"),
                MediaId = TryReadPayloadString(payload, "mediaId"),
            })
            .Where(item => item.ObjectId.HasValue && !string.IsNullOrWhiteSpace(item.SlotKey))
            .GroupBy(item => item.ObjectId!.Value)
            .ToDictionary(
                group => group.Key,
                group => group
                    .GroupBy(item => item.SlotKey!, StringComparer.OrdinalIgnoreCase)
                    .Count(slotGroup => !string.IsNullOrWhiteSpace(slotGroup.First().MediaId)));

        foreach (var objectId in objectIds)
        {
            if (!completedSlotsByObject.TryGetValue(objectId, out var completedSlots) || completedSlots <= 0)
            {
                result[objectId] = "empty";
                continue;
            }

            result[objectId] = completedSlots >= ReceiptSlotOrder.Length ? "complete" : "in_progress";
        }

        return result;
    }

    public async Task<bool> IsTaskCompleted(Guid orderId, Guid warehousemanId, CancellationToken ct)
    {
        var assignment = await GetCurrentAssignment(orderId, ct);
        if (assignment is null || assignment.WarehousemanId != warehousemanId)
            return false;

        var completion = await GetLatestCompletion(orderId, warehousemanId, assignment.AssignedAt, ct);
        return completion is not null;
    }

    public async Task<bool> IsTaskTerminal(Guid orderId, Guid warehousemanId, CancellationToken ct)
    {
        var assignment = await GetCurrentAssignment(orderId, ct);
        if (assignment is null || assignment.WarehousemanId != warehousemanId)
            return false;

        var summary = await GetTaskSummary(orderId, warehousemanId, ct);
        if (string.Equals(summary.Status, "not_required", StringComparison.Ordinal))
            return true;

        var completion = await GetLatestCompletion(orderId, warehousemanId, assignment.AssignedAt, ct);
        if (completion is not null)
            return true;

        var cancellation = await GetLatestCancellation(orderId, warehousemanId, assignment.AssignedAt, ct);
        return cancellation is not null;
    }

    public async Task<bool> IsTaskCancelled(Guid orderId, Guid warehousemanId, CancellationToken ct)
    {
        var assignment = await GetCurrentAssignment(orderId, ct);
        if (assignment is null || assignment.WarehousemanId != warehousemanId)
            return false;

        var cancellation = await GetLatestCancellation(orderId, warehousemanId, assignment.AssignedAt, ct);
        return cancellation is not null;
    }

    public async Task<OrderV2HistoryEntryEntity?> GetLatestCompletion(
        Guid orderId,
        Guid warehousemanId,
        DateTimeOffset? assignmentStartedAt,
        CancellationToken ct)
    {
        var query = _db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == orderId && x.EventType == "WarehousemanTaskCompleted")
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .AsQueryable();

        if (assignmentStartedAt.HasValue)
        {
            query = query.Where(x => x.OccurredAt >= assignmentStartedAt.Value)
                .OrderByDescending(x => x.OccurredAt)
                .ThenByDescending(x => x.Id);
        }

        var completions = await query
            .Select(x => new
            {
                Entry = x,
                WarehousemanId = TryReadPayloadGuid(x.PayloadJson, "warehousemanId"),
            })
            .ToListAsync(ct);

        return completions.FirstOrDefault(item => item.WarehousemanId == warehousemanId)?.Entry;
    }

    public async Task<OrderV2HistoryEntryEntity?> GetLatestCancellation(
        Guid orderId,
        Guid warehousemanId,
        DateTimeOffset? assignmentStartedAt,
        CancellationToken ct)
    {
        var query = _db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == orderId && x.EventType == "WarehousemanTaskCancelledByCoordinator")
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .AsQueryable();

        if (assignmentStartedAt.HasValue)
        {
            query = query.Where(x => x.OccurredAt >= assignmentStartedAt.Value)
                .OrderByDescending(x => x.OccurredAt)
                .ThenByDescending(x => x.Id);
        }

        var cancellations = await query
            .Select(x => new
            {
                Entry = x,
                WarehousemanId = TryReadPayloadGuid(x.PayloadJson, "warehousemanId"),
            })
            .ToListAsync(ct);

        return cancellations.FirstOrDefault(item => item.WarehousemanId == warehousemanId)?.Entry;
    }

    private static string? TryReadPayloadString(string? payloadJson, string propertyName)
    {
        if (string.IsNullOrWhiteSpace(payloadJson))
            return null;

        try
        {
            using var document = JsonDocument.Parse(payloadJson);
            if (!document.RootElement.TryGetProperty(propertyName, out var property))
                return null;

            return property.ValueKind == JsonValueKind.String ? property.GetString() : null;
        }
        catch (JsonException)
        {
            return null;
        }
    }

    private static Guid? TryReadPayloadGuid(string? payloadJson, string propertyName)
    {
        var value = TryReadPayloadString(payloadJson, propertyName);
        return Guid.TryParse(value, out var parsed) ? parsed : null;
    }

    private static bool IsAssignedWarehousemanTaskWithoutActiveObjects(
        WarehousemanTaskAssignment? assignment,
        Guid? warehousemanId,
        int totalObjects)
        => warehousemanId.HasValue
           && assignment is not null
           && assignment.WarehouseTransportRequired
           && assignment.WarehousemanId == warehousemanId
           && totalObjects == 0;

    private static bool IsWarehousemanReceiptNotRequired(DuringObjectTopologyItem item)
        => item.IsMissingOnStore || item.Cancellation is not null;
}

public sealed record WarehousemanTaskAssignment(
    bool WarehouseTransportRequired,
    Guid? WarehousemanId,
    DateTimeOffset AssignedAt);

public sealed record WarehousemanTaskSummary(
    string Status,
    bool CanComplete,
    string? CompletedAt,
    string? CancelledAt,
    int CompletedObjects,
    int TotalObjects);
