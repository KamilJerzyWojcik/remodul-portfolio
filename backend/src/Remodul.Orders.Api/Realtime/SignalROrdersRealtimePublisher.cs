using Remodul.Orders.Application.Ports;

namespace Remodul.Orders.Api;

public sealed class SignalROrdersRealtimePublisher(
    IOrdersRealtimeEventStore ordersRealtimeEventStore,
    IOrdersRealtimeDispatchSignal dispatchSignal) : IOrdersRealtimePublisher
{
    private readonly IOrdersRealtimeEventStore _ordersRealtimeEventStore = ordersRealtimeEventStore;
    private readonly IOrdersRealtimeDispatchSignal _dispatchSignal = dispatchSignal;

    public async Task PublishOrderChanged(OrdersRealtimeNotification notification, CancellationToken ct)
    {
        // Persist only; the dispatcher is the single fan-out path (Z2). Signalling after the event is
        // committed wakes the dispatcher for low-latency delivery without a second live fan-out (which
        // would race the dispatcher and double-deliver to clients).
        await _ordersRealtimeEventStore.Append(notification, ct);
        _dispatchSignal.Signal();
    }
}
