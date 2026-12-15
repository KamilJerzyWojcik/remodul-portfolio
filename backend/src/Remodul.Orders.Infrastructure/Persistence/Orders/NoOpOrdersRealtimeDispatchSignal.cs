using Remodul.Orders.Application.Ports;

namespace Remodul.Orders.Infrastructure.Persistence;

/// <summary>
/// Default no-op signal used when the SignalR realtime API layer is not wired (e.g. isolated module
/// tests). The hosting layer overrides this with the real in-process dispatcher signal.
/// </summary>
public sealed class NoOpOrdersRealtimeDispatchSignal : IOrdersRealtimeDispatchSignal
{
    public void Signal()
    {
    }
}
