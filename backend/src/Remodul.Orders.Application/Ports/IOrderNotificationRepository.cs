namespace Remodul.Orders.Application.Ports;

public interface IOrderNotificationRepository
{
    Task<IReadOnlyList<OrderNotificationItem>> ListInbox(Guid tenantAccountId, string ordersRole, CancellationToken ct);
    Task<bool> MarkAsRead(Guid notificationId, Guid tenantAccountId, string ordersRole, CancellationToken ct);
}

public sealed record OrderNotificationItem(
    Guid NotificationId,
    Guid OrderId,
    string EventType,
    bool IsRead,
    DateTimeOffset CreatedAt);
