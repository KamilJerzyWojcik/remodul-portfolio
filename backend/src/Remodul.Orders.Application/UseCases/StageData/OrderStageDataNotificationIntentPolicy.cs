namespace Remodul.Orders.Application.UseCases.StageData;

public static class OrderStageDataNotificationIntentPolicy
{
    public static OrderStageDataNotificationIntent? CreateWarehousemanAssignmentIntent(
        Guid orderId,
        bool previousWarehouseTransportRequired,
        Guid? previousWarehousemanId,
        bool warehouseTransportRequired,
        Guid? warehousemanId,
        Guid historyId)
    {
        if (!warehouseTransportRequired || !warehousemanId.HasValue)
            return null;

        if (previousWarehouseTransportRequired && previousWarehousemanId == warehousemanId.Value)
            return null;

        return new OrderStageDataNotificationIntent(
            OrderStageDataNotificationKind.WarehousemanTaskAssigned,
            orderId,
            warehousemanId.Value,
            historyId,
            "WarehousemanTaskAssigned",
            "Masz nowe zadanie magazynowe",
            $"/tasks/{orderId}");
    }

    public static OrderStageDataNotificationIntent CreateForemanNewOrderIntent(Guid orderId, Guid historyId)
        => new(
            OrderStageDataNotificationKind.ForemanNewOrder,
            orderId,
            TargetAccountId: null,
            historyId,
            "ForemanNewOrder",
            "Masz nowe zlecenie",
            $"/tasks/{orderId}");
}
