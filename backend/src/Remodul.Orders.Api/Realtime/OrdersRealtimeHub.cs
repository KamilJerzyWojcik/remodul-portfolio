using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.SharedKernel.Web;

namespace Remodul.Orders.Api;

[Authorize(Policy = "CompanyOnly")]
public sealed class OrdersRealtimeHub(
    IOrdersCoreAuthorizationService authorizationService,
    IOrderScopeReader orderScopeReader,
    IOrdersRealtimeAudienceReadPort ordersRealtimeAudienceReadPort) : Hub<IOrdersRealtimeClient>
{
    private readonly IOrdersCoreAuthorizationService _authorizationService = authorizationService;
    private readonly IOrderScopeReader _orderScopeReader = orderScopeReader;
    private readonly IOrdersRealtimeAudienceReadPort _ordersRealtimeAudienceReadPort = ordersRealtimeAudienceReadPort;

    public override async Task OnConnectedAsync()
    {
        // Server-side auto-join to the connection's own per-account group (Z4). The account id comes
        // from the authenticated claim, never from a client argument, so a connection can only ever
        // join its own acct group. This removes the connect↔subscribe race that dropped live events.
        // PWA connections route through the per-account group; web connections keep using the legacy
        // Subscribe* groups during the migration, so the two regimes never overlap on a single
        // connection (which would cause duplicate deliveries). Surface detection reuses the shared
        // BrowserSessionSurfaceResolver (header on LongPolling, Origin/Referer/Host fallback for the
        // headerless browser WebSocket upgrade) so it cannot drift from IAM auth surface resolution.
        if (IsPwaSurface() && TryResolveAccountId(out var accountId))
        {
            await Groups.AddToGroupAsync(
                Context.ConnectionId,
                OrdersRealtimeAudienceGroups.ForAccount(accountId),
                Context.ConnectionAborted);
        }

        await base.OnConnectedAsync();
    }

    private bool IsPwaSurface()
    {
        var httpContext = Context.GetHttpContext();
        return httpContext is not null
            && BrowserSessionSurfaceResolver.TryResolveForAuthentication(httpContext.Request, out var surface)
            && surface == BrowserSessionSurface.Pwa;
    }

    // Connection-readiness barrier. SignalR guarantees OnConnectedAsync completes before any hub
    // invocation is dispatched, so a client awaiting Ping knows its acct auto-join is in place before
    // it relies on live events. (Disconnected-window gaps are still covered by the resync endpoint.)
    public Task Ping() => Task.CompletedTask;

    public async Task SubscribeOrder(Guid orderId)
    {
        var actor = await ResolveActor(Context.ConnectionAborted);
        if (actor is null || !await _orderScopeReader.IsOrderInActorScope(actor, orderId, Context.ConnectionAborted))
            throw new HubException("PERMISSION_DENIED");

        await Groups.AddToGroupAsync(Context.ConnectionId, OrdersRealtimeAudienceGroups.ForOrder(orderId), Context.ConnectionAborted);
    }

    public async Task SubscribeWorkerInbox()
    {
        var actor = await ResolveActor(Context.ConnectionAborted);
        if (actor is null)
            throw new HubException("PERMISSION_DENIED");

        var workerId = await _ordersRealtimeAudienceReadPort.ResolveCurrentWorkerId(actor, Context.ConnectionAborted);
        if (!workerId.HasValue)
            throw new HubException("PERMISSION_DENIED");

        await Groups.AddToGroupAsync(Context.ConnectionId, OrdersRealtimeAudienceGroups.ForWorker(workerId.Value), Context.ConnectionAborted);
    }

    public async Task SubscribeActorInbox()
    {
        var actor = await ResolveActor(Context.ConnectionAborted);
        if (actor is null)
            throw new HubException("PERMISSION_DENIED");

        var groupName = await _ordersRealtimeAudienceReadPort.ResolveCurrentActorInboxGroup(actor, Context.ConnectionAborted);
        if (string.IsNullOrWhiteSpace(groupName))
            throw new HubException("PERMISSION_DENIED");

        await Groups.AddToGroupAsync(Context.ConnectionId, groupName, Context.ConnectionAborted);
    }

    private async Task<OrdersActorContext?> ResolveActor(CancellationToken ct)
    {
        if (!TryResolveAccountId(out var accountId))
            return null;

        return await _authorizationService.ResolveActor(accountId, ct);
    }

    private bool TryResolveAccountId(out Guid accountId)
    {
        var accountIdClaim = Context.User?.FindFirstValue("sub") ?? Context.User?.FindFirstValue(ClaimTypes.NameIdentifier);
        return Guid.TryParse(accountIdClaim, out accountId);
    }
}

public interface IOrdersRealtimeClient
{
    Task OrderChanged(OrdersRealtimeNotification notification);
}
