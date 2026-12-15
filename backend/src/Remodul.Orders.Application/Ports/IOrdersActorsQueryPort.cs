using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;

namespace Remodul.Orders.Application.Ports;

public interface IOrdersActorsQueryPort
{
    Task<OrdersUseCaseResult> ListExecutorCompanies(OrdersActorContext actor, CancellationToken ct);
    Task<OrdersUseCaseResult> ListPartners(OrdersActorContext actor, bool? includeInactive, CancellationToken ct);
    Task<OrdersUseCaseResult> ListWarehousemen(OrdersActorContext actor, bool? includeInactive, CancellationToken ct);
    Task<OrdersUseCaseResult> ListSpecialists(OrdersActorContext actor, bool? includeInactive, CancellationToken ct);
    Task<OrdersUseCaseResult> ListCoordinators(OrdersActorContext actor, bool? includeInactive, CancellationToken ct);
    Task<OrdersUseCaseResult> ListSubcontractors(OrdersActorContext actor, bool? includeInactive, CancellationToken ct);
}
