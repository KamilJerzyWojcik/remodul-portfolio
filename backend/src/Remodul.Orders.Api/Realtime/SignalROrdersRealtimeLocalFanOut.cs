using Microsoft.AspNetCore.SignalR;
using Remodul.Orders.Application.Ports;

namespace Remodul.Orders.Api;

public sealed class SignalROrdersRealtimeLocalFanOut(
    IHubContext<OrdersRealtimeHub, IOrdersRealtimeClient> hubContext,
    IOrdersRealtimeAudienceReadPort ordersRealtimeAudienceReadPort) : IOrdersRealtimeLocalFanOut
{
    private readonly IHubContext<OrdersRealtimeHub, IOrdersRealtimeClient> _hubContext = hubContext;
    private readonly IOrdersRealtimeAudienceReadPort _ordersRealtimeAudienceReadPort = ordersRealtimeAudienceReadPort;

    public async Task PublishOrderChanged(OrdersRealtimeNotification notification, CancellationToken ct)
    {
        // Primary path (Z4): fan out to one group per account from the denormalized audience captured
        // on the event. Connections auto-join their acct group in OnConnectedAsync, so this reaches
        // every participant without re-reading the database and without a client subscribe round-trip.
        var accountGroups = notification.AudienceAccountIds
            .Select(OrdersRealtimeAudienceGroups.ForAccount)
            .ToHashSet(StringComparer.Ordinal);

        // Legacy groups kept transitionally so the web frontend (still on Subscribe* + order/inbox
        // groups) keeps working until it is migrated to the acct model.
        await _hubContext.Clients
            .Group(OrdersRealtimeAudienceGroups.ForOrder(notification.OrderId))
            .OrderChanged(notification);

        var workerIds = await _ordersRealtimeAudienceReadPort.ListAssignedWorkerIds(notification.OrderId, ct);
        var actorInboxGroups = await _ordersRealtimeAudienceReadPort.ListActorInboxGroups(notification.OrderId, ct);
        var legacyGroups = workerIds
            .Select(OrdersRealtimeAudienceGroups.ForWorker)
            .Concat(actorInboxGroups);

        var groups = accountGroups
            .Concat(legacyGroups)
            .Distinct(StringComparer.Ordinal);

        foreach (var groupName in groups)
        {
            await _hubContext.Clients.Group(groupName).OrderChanged(notification);
        }
    }
}
