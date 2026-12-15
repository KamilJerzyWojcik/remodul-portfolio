using System.Text.Json.Nodes;
using Microsoft.EntityFrameworkCore;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class OrderCroGasCompletionStateReader(DbContext db)
{
    private static readonly string ForemanDuringCompletedEventType =
        ForemanHistoryEventKindPersistenceMapper.ToWire(ForemanHistoryEventKind.DuringCompleted);

    private readonly DbContext _db = db;

    public async Task<OrderCroGasCompletionState> Read(Guid orderId, CancellationToken ct)
    {
        var required = await IsCroGasRequired(orderId, ct);
        var duringPayloadJson = await LoadLatestPayload(orderId, ForemanDuringCompletedEventType, ct);
        var duringPayload = OrdersV2PayloadRules.ParsePayload(duringPayloadJson);
        var croGasPayload = duringPayload?["croGas"] as JsonObject;
        var foremanQuantityKg = OrdersV2PayloadRules.ReadPayloadString(croGasPayload, "quantityKg");

        if (!required)
            return OrderCroGasCompletionState.NotRequired(foremanQuantityKg);

        var coordinatorConfirmation = OrdersCoordinatorCroGasPayloads.Parse(
            await LoadLatestPayload(orderId, "CoordinatorCroGasConfirmed", ct));
        if (!string.IsNullOrWhiteSpace(coordinatorConfirmation?.QuantityKg))
        {
            return new OrderCroGasCompletionState(
                Required: true,
                Status: "confirmed_by_coordinator",
                QuantityKg: coordinatorConfirmation.QuantityKg,
                NameplatePhotoPresent: coordinatorConfirmation.NameplatePhoto is not null,
                ScaleWithCylinderPhotoPresent: coordinatorConfirmation.ScaleWithCylinderPhoto is not null);
        }

        var mode = OrdersV2PayloadRules.ReadPayloadString(croGasPayload, "mode");
        var status = string.Equals(mode, "deferred_to_coordinator", StringComparison.OrdinalIgnoreCase)
            ? "deferred_to_coordinator"
            : !string.IsNullOrWhiteSpace(foremanQuantityKg)
                ? "measured"
                : "pending_measurement";

        return new OrderCroGasCompletionState(
            Required: true,
            Status: status,
            QuantityKg: foremanQuantityKg,
            NameplatePhotoPresent: false,
            ScaleWithCylinderPhotoPresent: false);
    }

    private async Task<bool> IsCroGasRequired(Guid orderId, CancellationToken ct)
    {
        var coordinatorPayloads = await _db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == orderId && x.EventType == "CoordinatorDataCollectionUpdated")
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .Select(x => x.PayloadJson)
            .ToListAsync(ct);

        return coordinatorPayloads.Any(payloadJson =>
            OrdersV2PayloadRules.ReadPayloadBool(
                OrdersV2PayloadRules.ParsePayload(payloadJson),
                "collectGasForCro"));
    }

    private Task<string?> LoadLatestPayload(Guid orderId, string eventType, CancellationToken ct)
        => _db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == orderId && x.EventType == eventType)
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .Select(x => x.PayloadJson)
            .FirstOrDefaultAsync(ct);
}

public sealed record OrderCroGasCompletionState(
    bool Required,
    string Status,
    string? QuantityKg,
    bool NameplatePhotoPresent,
    bool ScaleWithCylinderPhotoPresent)
{
    public static OrderCroGasCompletionState NotRequired(string? quantityKg)
        => new(
            Required: false,
            Status: "not_required",
            QuantityKg: quantityKg,
            NameplatePhotoPresent: false,
            ScaleWithCylinderPhotoPresent: false);

    public bool RequiresCoordinatorCompletion
        => Required && Status is "deferred_to_coordinator" or "pending_measurement";

    public bool QuantityPresent
        => !string.IsNullOrWhiteSpace(QuantityKg);
}
