namespace Remodul.Orders.Application.Ports;

/// <summary>
/// Wakes the realtime dispatcher immediately after a realtime event is persisted (Z2). The dispatcher
/// is the single fan-out path: it drains newly committed events from the store in id order and pushes
/// them to SignalR groups exactly once. The signal is a low-latency hint; a periodic safety poll in the
/// dispatcher guarantees at-least-once delivery even if a signal is dropped.
/// </summary>
public interface IOrdersRealtimeDispatchSignal
{
    void Signal();
}
