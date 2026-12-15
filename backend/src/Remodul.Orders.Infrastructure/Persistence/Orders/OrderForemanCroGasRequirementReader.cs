using Microsoft.EntityFrameworkCore;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

internal static class OrderForemanCroGasRequirementReader
{
    private static readonly string CoordinatorDataCollectionUpdatedEventType =
        OrdersHistoryEventTypeMapper.ToWire(OrdersHistoryEventType.CoordinatorDataCollectionUpdated);

    public static async Task<bool> IsCroGasRequired(DbContext db, Guid orderId, CancellationToken ct)
    {
        var payloads = await db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == orderId && x.EventType == CoordinatorDataCollectionUpdatedEventType)
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .Select(x => x.PayloadJson)
            .ToListAsync(ct);

        return payloads.Any(IsCroGasRequired);
    }

    private static bool IsCroGasRequired(string? payloadJson)
        => OrdersV2PayloadRules.ReadPayloadBool(
            OrdersV2PayloadRules.ParsePayload(payloadJson),
            "collectGasForCro");
}
