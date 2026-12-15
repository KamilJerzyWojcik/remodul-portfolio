namespace Remodul.Notifications.Domain;

public enum NotificationChannel
{
    AppRelease,
    OrderCoordinatorAlerts,
    OrderPartnerActions,
    OrderWarehousemanActions,
    OrderForemanActions,
}

public static class NotificationChannelNames
{
    public const string AppRelease = "app_release";
    public const string OrderCoordinatorAlerts = "orders_coordinator_alerts";
    public const string OrderPartnerActions = "orders_partner_actions";
    public const string OrderWarehousemanActions = "orders_warehouseman_actions";
    public const string OrderForemanActions = "orders_foreman_actions";

    public static string ToStorageValue(NotificationChannel channel)
        => channel switch
        {
            NotificationChannel.AppRelease => AppRelease,
            NotificationChannel.OrderCoordinatorAlerts => OrderCoordinatorAlerts,
            NotificationChannel.OrderPartnerActions => OrderPartnerActions,
            NotificationChannel.OrderWarehousemanActions => OrderWarehousemanActions,
            NotificationChannel.OrderForemanActions => OrderForemanActions,
            _ => throw new ArgumentOutOfRangeException(nameof(channel), channel, null),
        };

    public static NotificationChannel? TryParse(string? rawChannel)
        => rawChannel?.Trim() switch
        {
            AppRelease => NotificationChannel.AppRelease,
            OrderCoordinatorAlerts => NotificationChannel.OrderCoordinatorAlerts,
            OrderPartnerActions => NotificationChannel.OrderPartnerActions,
            OrderWarehousemanActions => NotificationChannel.OrderWarehousemanActions,
            OrderForemanActions => NotificationChannel.OrderForemanActions,
            _ => null,
        };

    public static NotificationChannel FromStorageValueOrDefault(string channel)
        => TryParse(channel) ?? NotificationChannel.AppRelease;
}
