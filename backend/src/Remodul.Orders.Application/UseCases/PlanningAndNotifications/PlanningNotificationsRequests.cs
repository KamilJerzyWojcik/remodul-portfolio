using MediatR;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;

namespace Remodul.Orders.Application.UseCases.PlanningAndNotifications;

public sealed record GetOrderDateAvailabilityCommand(
    Guid ExecutorCompanyId,
    string From,
    string To,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class GetOrderDateAvailabilityCommandHandler(IOrdersPlanningQueryPort repository)
    : IRequestHandler<GetOrderDateAvailabilityCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(GetOrderDateAvailabilityCommand request, CancellationToken cancellationToken)
        => repository.GetOrderDateAvailability(
            request.ExecutorCompanyId,
            request.From.Trim(),
            request.To.Trim(),
            request.Actor,
            cancellationToken);
}

public sealed record GetPlanningCalendarQuery(
    string From,
    string To,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class GetPlanningCalendarQueryHandler(IOrdersPlanningQueryPort repository)
    : IRequestHandler<GetPlanningCalendarQuery, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(GetPlanningCalendarQuery request, CancellationToken cancellationToken)
        => repository.GetPlanningCalendar(
            request.Actor,
            request.From.Trim(),
            request.To.Trim(),
            cancellationToken);
}

public sealed record GetCoordinatorBoardQuery(
    string From,
    int Days,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class GetCoordinatorBoardQueryHandler(IOrdersPlanningQueryPort repository)
    : IRequestHandler<GetCoordinatorBoardQuery, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(GetCoordinatorBoardQuery request, CancellationToken cancellationToken)
        => repository.GetCoordinatorBoard(
            request.Actor,
            request.From.Trim(),
            request.Days,
            cancellationToken);
}

public sealed record GetCoordinatorCroBoardQuery(
    string From,
    string To,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class GetCoordinatorCroBoardQueryHandler(IOrdersPlanningQueryPort repository)
    : IRequestHandler<GetCoordinatorCroBoardQuery, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(GetCoordinatorCroBoardQuery request, CancellationToken cancellationToken)
        => repository.GetCoordinatorCroBoard(
            request.Actor,
            request.From.Trim(),
            request.To.Trim(),
            cancellationToken);
}

public sealed record GetPlanningCalendarFutureQuery(
    string From,
    int? Limit,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class GetPlanningCalendarFutureQueryHandler(IOrdersPlanningQueryPort repository)
    : IRequestHandler<GetPlanningCalendarFutureQuery, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(GetPlanningCalendarFutureQuery request, CancellationToken cancellationToken)
        => repository.GetPlanningCalendarFuture(
            request.Actor,
            request.From.Trim(),
            request.Limit,
            cancellationToken);
}
