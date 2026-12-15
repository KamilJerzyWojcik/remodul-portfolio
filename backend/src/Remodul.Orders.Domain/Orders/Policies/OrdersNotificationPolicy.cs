namespace Remodul.Orders.Domain.Orders.Policies;

public static class OrdersNotificationPolicy
{
    public static bool CanListNotifications(string ordersRole)
        => !string.IsNullOrWhiteSpace(ordersRole);

    public static bool CanAcknowledgeNotifications(string ordersRole)
        => !string.IsNullOrWhiteSpace(ordersRole);
}
