using Remodul.Orders.Application.Ports;

namespace Remodul.Orders.Api;

/// <summary>
/// Drains realtime events from the durable store in id order and fans each out to SignalR groups
/// exactly once. Invoked by <see cref="OrdersRealtimeDispatcher"/> on every wake-up (signal or safety
/// poll); it does not poll on its own timer. Formerly named <c>OrdersRealtimeDatabaseFanOutPoller</c>.
/// </summary>
public sealed class OrdersRealtimeEventDrainer(
    IOrdersRealtimeEventStore eventStore,
    IOrdersRealtimeLocalFanOut localFanOut)
{
    private readonly IOrdersRealtimeEventStore _eventStore = eventStore;
    private readonly IOrdersRealtimeLocalFanOut _localFanOut = localFanOut;

    public Task<long> GetStartCursor(CancellationToken ct)
        => _eventStore.GetLatestEventId(ct);

    public async Task<long> PollOnce(long afterEventId, int batchSize, CancellationToken ct)
    {
        var events = await _eventStore.ListAfter(afterEventId, batchSize, ct);
        var nextCursor = afterEventId;

        foreach (var realtimeEvent in events)
        {
            await _localFanOut.PublishOrderChanged(realtimeEvent, ct);
            nextCursor = Math.Max(nextCursor, realtimeEvent.EventId);
        }

        return nextCursor;
    }
}
