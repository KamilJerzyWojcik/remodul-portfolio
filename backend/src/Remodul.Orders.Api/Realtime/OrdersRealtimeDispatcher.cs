using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace Remodul.Orders.Api;

/// <summary>
/// Single fan-out path for realtime events (Z2). Replaces the old 1s polling worker. After a publisher
/// persists an event it raises <see cref="OrdersRealtimeDispatchSignal"/>; this loop wakes, drains every
/// event with id greater than its cursor, fans each out exactly once (one reader, one cursor → ordered
/// and no duplicates), and advances the cursor.
///
/// The dispatch signal is in-process only (no broker), so it wakes the dispatcher on the SAME instance
/// that persisted the event. On multi-instance deployments the <see cref="SafetyPollInterval"/> is also
/// the cross-instance fan-out mechanism: an event written on instance A reaches a client connected to
/// instance B on B's next safety poll. The interval is therefore the worst-case cross-instance latency
/// and is kept at 1s to match the old polling worker; it also makes delivery at-least-once if a signal
/// is ever dropped. (A backplane / LISTEN-NOTIFY would remove the cross-instance delay but is out of
/// scope — see ADR-102.)
/// </summary>
public sealed class OrdersRealtimeDispatcher(
    IServiceScopeFactory scopeFactory,
    OrdersRealtimeDispatchSignal signal,
    ILogger<OrdersRealtimeDispatcher> logger) : BackgroundService
{
    private static readonly TimeSpan SafetyPollInterval = TimeSpan.FromSeconds(1);
    private const int BatchSize = 100;

    private readonly IServiceScopeFactory _scopeFactory = scopeFactory;
    private readonly OrdersRealtimeDispatchSignal _signal = signal;
    private readonly ILogger<OrdersRealtimeDispatcher> _logger = logger;

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        var cursor = await GetStartCursor(stoppingToken);

        while (!stoppingToken.IsCancellationRequested)
        {
            cursor = await DrainFrom(cursor, stoppingToken);
            if (stoppingToken.IsCancellationRequested)
                return;

            await WaitForNextTick(stoppingToken);
        }
    }

    private async Task<long> DrainFrom(long cursor, CancellationToken stoppingToken)
    {
        try
        {
            await using var scope = _scopeFactory.CreateAsyncScope();
            var drainer = scope.ServiceProvider.GetRequiredService<OrdersRealtimeEventDrainer>();

            // Reset-safety: if the latest persisted id is below our cursor the event log was rewound
            // (test reset / restore). Rewind the cursor so freshly written events are not skipped.
            // In production ids only ever grow, so this branch never triggers there.
            var latestEventId = await drainer.GetStartCursor(stoppingToken);
            if (latestEventId < cursor)
                cursor = 0;

            return await drainer.PollOnce(cursor, BatchSize, stoppingToken);
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
        {
            return cursor;
        }
        catch (Exception error)
        {
            _logger.LogWarning(error, "Orders realtime dispatch drain failed; safety poll will retry.");
            return cursor;
        }
    }

    private async Task WaitForNextTick(CancellationToken stoppingToken)
    {
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(stoppingToken);
        timeout.CancelAfter(SafetyPollInterval);
        try
        {
            await _signal.WaitForSignalAsync(timeout.Token);
        }
        catch (OperationCanceledException)
        {
            // Either the safety-poll interval elapsed (drain again) or the host is shutting down.
        }
    }

    private async Task<long> GetStartCursor(CancellationToken stoppingToken)
    {
        try
        {
            await using var scope = _scopeFactory.CreateAsyncScope();
            var drainer = scope.ServiceProvider.GetRequiredService<OrdersRealtimeEventDrainer>();
            return await drainer.GetStartCursor(stoppingToken);
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
        {
            throw;
        }
        catch (Exception error)
        {
            _logger.LogWarning(error, "Orders realtime dispatch start cursor could not be resolved.");
            return 0;
        }
    }
}
