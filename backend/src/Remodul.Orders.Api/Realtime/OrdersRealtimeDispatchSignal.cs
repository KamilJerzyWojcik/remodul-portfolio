using System.Threading.Channels;
using Remodul.Orders.Application.Ports;

namespace Remodul.Orders.Api;

/// <summary>
/// In-process wake-up channel for the realtime dispatcher (Z2, KISS — no broker, no Postgres LISTEN).
/// Coalesces bursts: many <see cref="Signal"/> calls collapse to a single pending wake-up, because the
/// dispatcher always drains from its cursor regardless of how many signals arrived.
/// </summary>
public sealed class OrdersRealtimeDispatchSignal : IOrdersRealtimeDispatchSignal
{
    private readonly Channel<bool> _channel = Channel.CreateBounded<bool>(
        new BoundedChannelOptions(1)
        {
            FullMode = BoundedChannelFullMode.DropWrite,
            SingleReader = true,
        });

    public void Signal()
        => _channel.Writer.TryWrite(true);

    public async Task WaitForSignalAsync(CancellationToken ct)
        => await _channel.Reader.ReadAsync(ct);
}
