using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;

namespace Remodul.Orders.Application.Ports;

public interface IOrdersPlanningQueryPort
{
    Task<OrdersUseCaseResult> GetOrderDateAvailability(
        Guid executorCompanyId,
        string from,
        string to,
        OrdersActorContext actor,
        CancellationToken ct);

    Task<OrdersUseCaseResult> GetPlanningCalendar(
        OrdersActorContext actor,
        string from,
        string to,
        CancellationToken ct);

    Task<OrdersUseCaseResult> GetCoordinatorBoard(
        OrdersActorContext actor,
        string from,
        int days,
        CancellationToken ct);

    Task<OrdersUseCaseResult> GetCoordinatorCroBoard(
        OrdersActorContext actor,
        string from,
        string to,
        CancellationToken ct);

    Task<OrdersUseCaseResult> GetPlanningCalendarFuture(
        OrdersActorContext actor,
        string from,
        int? limit,
        CancellationToken ct);
}
