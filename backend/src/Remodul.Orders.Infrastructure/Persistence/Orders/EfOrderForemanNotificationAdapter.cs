using Remodul.Orders.Application.Ports;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class EfOrderForemanNotificationAdapter(
    OrdersRealtimeNotificationFactory ordersRealtimeNotificationFactory)
    : IOrderForemanNotificationPort
{
    public Task<OrdersRealtimeNotification> BuildWorkflowChanged(Guid orderId, CancellationToken ct)
        => ordersRealtimeNotificationFactory.CreateWorkflowChanged(orderId, ct);
}
