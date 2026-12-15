using System.Text.Json.Nodes;
using Microsoft.EntityFrameworkCore;
using Remodul.Orders.Application.Workflow;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;
using static Remodul.Orders.Infrastructure.Persistence.PlanningCalendarPayloadReader;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class CoordinatorCroBoardRowsReader(DbContext db)
{
    private readonly DbContext _db = db;

    internal async Task<List<CoordinatorCroBoardRow>> GetRows(
        IQueryable<OrderV2OrderEntity> query,
        CancellationToken ct)
    {
        var orders = await query
            .OrderBy(x => x.ExecutionDate)
            .ThenBy(x => x.OrderNumber)
            .ToListAsync(ct);

        if (orders.Count == 0)
            return [];

        var orderIds = orders.Select(x => x.Id).ToList();
        var orderIdSet = orderIds.ToHashSet();
        var duringCompletedEventType = ForemanHistoryEventKindPersistenceMapper.ToWire(ForemanHistoryEventKind.DuringCompleted);
        var croGasClearedEventType = ForemanHistoryEventKindPersistenceMapper.ToWire(ForemanHistoryEventKind.DuringCroGasCleared);
        var historyEntries = await _db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x =>
                orderIdSet.Contains(x.OrderId)
                    && (
                        x.EventType == "OrderCreated"
                        || x.EventType == "CoordinatorDataCollectionUpdated"
                        || x.EventType == duringCompletedEventType
                        || x.EventType == croGasClearedEventType
                        || x.EventType == "CoordinatorCroGasConfirmed"))
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .ToListAsync(ct);

        var createdByOrderId = historyEntries
            .Where(x => x.EventType == "OrderCreated")
            .GroupBy(x => x.OrderId)
            .ToDictionary(x => x.Key, x => x.FirstOrDefault());
        var coordinatorByOrderId = historyEntries
            .Where(x => x.EventType == "CoordinatorDataCollectionUpdated")
            .GroupBy(x => x.OrderId)
            .ToDictionary(x => x.Key, x => x.ToList());
        var duringByOrderId = historyEntries
            .Where(x => x.EventType == duringCompletedEventType)
            .GroupBy(x => x.OrderId)
            .ToDictionary(x => x.Key, x => x.FirstOrDefault());
        var confirmedByOrderId = historyEntries
            .Where(x => x.EventType == "CoordinatorCroGasConfirmed")
            .GroupBy(x => x.OrderId)
            .ToDictionary(x => x.Key, x => x.FirstOrDefault());
        var clearedByOrderId = historyEntries
            .Where(x => x.EventType == croGasClearedEventType)
            .GroupBy(x => x.OrderId)
            .ToDictionary(x => x.Key, x => x.FirstOrDefault());

        var rows = new List<CoordinatorCroBoardRow>();
        foreach (var order in orders)
        {
            coordinatorByOrderId.TryGetValue(order.Id, out var coordinatorEntries);
            var required = coordinatorEntries is { Count: > 0 }
                && coordinatorEntries.Any(entry => OrdersV2PayloadRules.ReadPayloadBool(ParsePayload(entry.PayloadJson), "collectGasForCro"));
            if (!required)
                continue;

            createdByOrderId.TryGetValue(order.Id, out var createdEntry);
            duringByOrderId.TryGetValue(order.Id, out var duringEntry);
            confirmedByOrderId.TryGetValue(order.Id, out var confirmedEntry);
            clearedByOrderId.TryGetValue(order.Id, out var clearedEntry);

            var createdPayload = ParsePayload(createdEntry?.PayloadJson);
            var duringPayload = ParsePayload(duringEntry?.PayloadJson);
            var croGasPayload = duringPayload?["croGas"] as JsonObject;
            var confirmedPayload = OrdersCoordinatorCroGasPayloads.Parse(confirmedEntry?.PayloadJson);

            var locationLabel = OrdersV2PayloadRules.ResolveOrderLocation(order.Location, createdPayload);
            var status = "pending_measurement";
            string? quantityKg = null;
            var clearOverridesForemanMeasurement = false;

            if (clearedEntry is not null
                && (confirmedEntry is null || clearedEntry.OccurredAt >= confirmedEntry.OccurredAt)
                && (duringEntry is null || clearedEntry.OccurredAt >= duringEntry.OccurredAt))
            {
                var clearedPayload = ParsePayload(clearedEntry.PayloadJson);
                var clearedMode = ReadPayloadString(clearedPayload, "mode");
                if (string.Equals(clearedMode, "deferred_to_coordinator", StringComparison.OrdinalIgnoreCase))
                {
                    status = "deferred_to_coordinator";
                    clearOverridesForemanMeasurement = true;
                }
                else
                {
                    continue;
                }
            }

            if (!string.IsNullOrWhiteSpace(confirmedPayload?.QuantityKg))
            {
                status = "confirmed_by_coordinator";
                quantityKg = confirmedPayload!.QuantityKg;
            }
            else if (!clearOverridesForemanMeasurement && croGasPayload is not null)
            {
                var mode = ReadPayloadString(croGasPayload, "mode");
                var measuredQuantityKg = ReadPayloadString(croGasPayload, "quantityKg");
                if (string.Equals(mode, "deferred_to_coordinator", StringComparison.OrdinalIgnoreCase))
                {
                    status = "deferred_to_coordinator";
                }
                else if (!string.IsNullOrWhiteSpace(measuredQuantityKg))
                {
                    status = "measured";
                    quantityKg = measuredQuantityKg;
                }
            }

            rows.Add(new CoordinatorCroBoardRow(
                order.Id,
                order.OrderNumber,
                order.ExecutionDate.ToString("yyyy-MM-dd"),
                locationLabel,
                status,
                quantityKg));
        }

        return rows;
    }
}

internal sealed record CoordinatorCroBoardRow(
    Guid OrderId,
    string OrderNumber,
    string ExecutionDate,
    string LocationLabel,
    string Status,
    string? QuantityKg);
