using Microsoft.EntityFrameworkCore;
using Remodul.Orders.Application.Ports;

namespace Remodul.Orders.Infrastructure.Persistence;

/// <inheritdoc />
public sealed class EfOrdersUnitOfWork(
    DbContext db,
    IOrdersRealtimeEventStore eventStore,
    IOrdersRealtimeDispatchSignal dispatchSignal) : IOrdersUnitOfWork
{
    private readonly DbContext _db = db;
    private readonly IOrdersRealtimeEventStore _eventStore = eventStore;
    private readonly IOrdersRealtimeDispatchSignal _dispatchSignal = dispatchSignal;

    public async Task<TResult> ExecuteAtomicallyAsync<TResult>(
        Func<Task<TResult>> mutation,
        Func<TResult, Task<IReadOnlyList<OrdersRealtimeNotification>>> buildNotifications,
        CancellationToken ct)
    {
        // Nested call (an outer transaction already owns the unit of work): append within the ambient
        // transaction and let the outer scope commit and signal. The dispatcher safety poll covers the
        // skipped signal for the nested events.
        if (_db.Database.CurrentTransaction is not null)
        {
            var nestedResult = await mutation();
            await AppendAll(nestedResult, buildNotifications, ct);
            return nestedResult;
        }

        await using var transaction = await _db.Database.BeginTransactionAsync(ct);
        var result = await mutation();
        var appended = await AppendAll(result, buildNotifications, ct);
        await transaction.CommitAsync(ct);

        if (appended)
            _dispatchSignal.Signal();

        return result;
    }

    private async Task<bool> AppendAll<TResult>(
        TResult result,
        Func<TResult, Task<IReadOnlyList<OrdersRealtimeNotification>>> buildNotifications,
        CancellationToken ct)
    {
        var notifications = await buildNotifications(result);
        foreach (var notification in notifications)
        {
            await _eventStore.Append(notification, ct);
        }

        return notifications.Count > 0;
    }
}
