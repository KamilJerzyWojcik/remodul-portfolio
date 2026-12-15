using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;

namespace Remodul.Orders.Application.Ports;

public interface IOrderAssignmentPort
{
    Task<OrdersUseCaseResult> AssignSubcontractor(
        Guid orderId,
        Guid subcontractorId,
        OrdersActorContext actor,
        CancellationToken ct);

    Task<OrdersUseCaseResult> RevokeSubcontractorAssignment(
        Guid orderId,
        OrdersActorContext actor,
        CancellationToken ct);

    Task<OrdersUseCaseResult> CompleteCrewBySubcontractor(
        Guid orderId,
        Guid foremanWorkerId,
        IReadOnlyList<Guid>? workerIds,
        OrdersActorContext actor,
        CancellationToken ct);
}
