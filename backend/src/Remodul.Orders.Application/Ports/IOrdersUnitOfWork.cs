namespace Remodul.Orders.Application.Ports;

/// <summary>
/// Runs a quick order mutation and its realtime event(s) in a single database transaction (Z1), so a
/// realtime event row exists if and only if the mutation committed. The dispatcher is signalled only
/// after a successful commit, giving low-latency delivery without a lost-event window on crash.
/// </summary>
/// <remarks>
/// Use only for fast DB mutations. Long-running operations (e.g. Playwright PDF generation in the
/// work-documentation / modernization-protocol paths) must NOT be wrapped, because that would hold a
/// database transaction open across the render. Those paths append the event right after committing and
/// rely on client resync for the (rare) crash window.
/// </remarks>
public interface IOrdersUnitOfWork
{
    Task<TResult> ExecuteAtomicallyAsync<TResult>(
        Func<Task<TResult>> mutation,
        Func<TResult, Task<IReadOnlyList<OrdersRealtimeNotification>>> buildNotifications,
        CancellationToken ct);
}
