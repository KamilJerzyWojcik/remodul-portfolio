using MediatR;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;

namespace Remodul.Orders.Application.UseCases.OrdersCore;

public sealed record ForemanPwaTaskListItemResponse(
    Guid OrderId,
    string OrderNumber,
    string OrderType,
    string ExecutionDate,
    string Location);

public sealed record ForemanPwaTaskDetailResponse(
    Guid OrderId,
    string OrderNumber,
    string OrderType,
    string ExecutionDate,
    string Location,
    string? PartnerName,
    string? PartnerPhone);

public sealed record ListForemanPwaTasksQuery(OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class ListForemanPwaTasksQueryHandler(IOrderForemanPwaTasksReadPort repository)
    : IRequestHandler<ListForemanPwaTasksQuery, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(ListForemanPwaTasksQuery request, CancellationToken cancellationToken)
        => repository.ListForemanTasks(request.Actor, cancellationToken);
}

public sealed record GetForemanPwaTaskQuery(
    Guid OrderId,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class GetForemanPwaTaskQueryHandler(IOrderForemanPwaTasksReadPort repository)
    : IRequestHandler<GetForemanPwaTaskQuery, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(GetForemanPwaTaskQuery request, CancellationToken cancellationToken)
        => repository.GetForemanTask(request.OrderId, request.Actor, cancellationToken);
}
