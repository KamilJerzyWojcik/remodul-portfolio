using MediatR;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;

namespace Remodul.Orders.Application.UseCases.OrdersCore;

public sealed record GetOrderHistoryQuery(
    Guid OrderId,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class GetOrderHistoryQueryHandler(IOrderHistoryReadPort repository)
    : IRequestHandler<GetOrderHistoryQuery, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(GetOrderHistoryQuery request, CancellationToken cancellationToken)
        => repository.GetOrderHistory(request.OrderId, request.Actor, cancellationToken);
}

public sealed record GetCoordinatorTimelineQuery(
    Guid OrderId,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class GetCoordinatorTimelineQueryHandler(IOrderCoordinatorTimelineReadPort repository)
    : IRequestHandler<GetCoordinatorTimelineQuery, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(GetCoordinatorTimelineQuery request, CancellationToken cancellationToken)
        => repository.GetCoordinatorTimeline(request.OrderId, request.Actor, cancellationToken);
}

public sealed record GetWarehouseDeliveryObjectCatalogQuery(
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class GetWarehouseDeliveryObjectCatalogQueryHandler(IOrderWarehouseDeliveryObjectCatalogReadPort repository)
    : IRequestHandler<GetWarehouseDeliveryObjectCatalogQuery, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(GetWarehouseDeliveryObjectCatalogQuery request, CancellationToken cancellationToken)
        => repository.GetCatalog(request.Actor, cancellationToken);
}

public sealed record GetOrderQuery(
    Guid OrderId,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class GetOrderQueryHandler(IOrderDetailsReadPort repository)
    : IRequestHandler<GetOrderQuery, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(GetOrderQuery request, CancellationToken cancellationToken)
        => repository.GetOrder(request.OrderId, request.Actor, cancellationToken);
}

public sealed record GetPartnerOrderViewQuery(
    Guid OrderId,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class GetPartnerOrderViewQueryHandler(IOrderDetailsReadPort repository)
    : IRequestHandler<GetPartnerOrderViewQuery, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(GetPartnerOrderViewQuery request, CancellationToken cancellationToken)
        => repository.GetPartnerView(request.OrderId, request.Actor, cancellationToken);
}

public sealed record ListOrdersQuery(
    string? Status,
    bool? RequiresAction,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class ListOrdersQueryHandler(IOrdersListReadPort repository)
    : IRequestHandler<ListOrdersQuery, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(ListOrdersQuery request, CancellationToken cancellationToken)
        => repository.ListOrders(request.Actor, request.Status, request.RequiresAction, cancellationToken);
}

public sealed record GetOrdersPlanningCalendarQuery(
    string From,
    string To,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class GetOrdersPlanningCalendarQueryHandler(IOrdersPlanningCalendarReadPort repository)
    : IRequestHandler<GetOrdersPlanningCalendarQuery, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(GetOrdersPlanningCalendarQuery request, CancellationToken cancellationToken)
        => repository.GetPlanningCalendar(request.Actor, request.From.Trim(), request.To.Trim(), cancellationToken);
}
