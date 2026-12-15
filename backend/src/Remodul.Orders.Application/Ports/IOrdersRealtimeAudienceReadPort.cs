using Remodul.Orders.Application.UseCases.Common;

namespace Remodul.Orders.Application.Ports;

public interface IOrdersRealtimeAudienceReadPort
{
    Task<Guid?> ResolveCurrentWorkerId(OrdersActorContext actor, CancellationToken ct);

    Task<IReadOnlyList<Guid>> ListAssignedWorkerIds(Guid orderId, CancellationToken ct);

    Task<string?> ResolveCurrentActorInboxGroup(OrdersActorContext actor, CancellationToken ct);

    Task<IReadOnlyList<string>> ListActorInboxGroups(Guid orderId, CancellationToken ct);
}
