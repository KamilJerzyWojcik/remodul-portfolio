using MediatR;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;

namespace Remodul.Orders.Application.UseCases.OrdersCore;

public sealed record CoordinatorPwaTasksResponse(
    IReadOnlyList<CoordinatorPwaAlertItemResponse> Alerts,
    IReadOnlyList<CoordinatorPwaTaskListItemResponse> Active);

public sealed record CoordinatorPwaAlertItemResponse(
    Guid OrderId,
    string OrderNumber,
    string EventKind,
    string EventLabel,
    string Location,
    DateTimeOffset OccurredAt);

public sealed record CoordinatorPwaTaskListItemResponse(
    Guid OrderId,
    string OrderNumber,
    string Location,
    string ExecutionDate,
    string BusinessStatus);

public sealed record CoordinatorPwaTaskDetailsResponse(
    Guid OrderId,
    string OrderNumber,
    string Location,
    string ExecutionDate,
    string BusinessStatus,
    CoordinatorPwaAlertItemResponse? LatestAlert);

public sealed record ListCoordinatorPwaTasksQuery(OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class ListCoordinatorPwaTasksQueryHandler(IOrderCoordinatorPwaTasksReadPort repository)
    : IRequestHandler<ListCoordinatorPwaTasksQuery, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(ListCoordinatorPwaTasksQuery request, CancellationToken cancellationToken)
        => repository.ListCoordinatorTasks(request.Actor, cancellationToken);
}

public sealed record GetCoordinatorPwaTaskDetailsQuery(Guid OrderId, OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class GetCoordinatorPwaTaskDetailsQueryHandler(IOrderCoordinatorPwaTasksReadPort repository)
    : IRequestHandler<GetCoordinatorPwaTaskDetailsQuery, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(GetCoordinatorPwaTaskDetailsQuery request, CancellationToken cancellationToken)
        => repository.GetCoordinatorTaskDetails(request.OrderId, request.Actor, cancellationToken);
}
