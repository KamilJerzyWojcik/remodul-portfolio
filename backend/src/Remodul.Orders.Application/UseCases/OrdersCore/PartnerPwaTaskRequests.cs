using MediatR;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;

namespace Remodul.Orders.Application.UseCases.OrdersCore;

public sealed record PartnerPwaTasksListResponse(
    IReadOnlyList<PartnerPwaTaskListItemResponse> Active,
    IReadOnlyList<PartnerPwaTaskListItemResponse> Completed);

public sealed record PartnerPwaTaskListItemResponse(
    Guid OrderId,
    string OrderNumber,
    string Address,
    string ListStatus,
    string? CompletedAt);

public sealed record ListPartnerPwaTasksQuery(OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class ListPartnerPwaTasksQueryHandler(IOrderPartnerPwaTasksReadPort repository)
    : IRequestHandler<ListPartnerPwaTasksQuery, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(ListPartnerPwaTasksQuery request, CancellationToken cancellationToken)
        => repository.ListPartnerTasks(request.Actor, cancellationToken);
}
