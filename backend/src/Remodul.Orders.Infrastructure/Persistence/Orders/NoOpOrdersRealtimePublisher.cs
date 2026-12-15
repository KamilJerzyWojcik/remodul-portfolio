using Remodul.Orders.Application.Ports;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class NoOpOrdersRealtimePublisher : IOrdersRealtimePublisher
{
    public Task PublishOrderChanged(OrdersRealtimeNotification notification, CancellationToken ct)
        => Task.CompletedTask;
}
