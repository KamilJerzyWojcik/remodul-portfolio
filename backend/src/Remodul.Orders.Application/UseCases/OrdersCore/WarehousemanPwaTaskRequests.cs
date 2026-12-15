using MediatR;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;

namespace Remodul.Orders.Application.UseCases.OrdersCore;

public sealed record WarehousemanPwaTaskListItemResponse(
    Guid OrderId,
    string OrderNumber,
    string ExecutionDate,
    string Location,
    WarehousemanPwaTaskSummaryResponse WarehousemanTask,
    WarehousemanPwaReceiptReadinessResponse WarehouseReceiptReadiness);

public sealed record WarehousemanPwaTaskSummaryResponse(
    string Status,
    bool CanComplete,
    string? CompletedAt,
    int CompletedObjects,
    int TotalObjects);

public sealed record WarehousemanPwaReceiptReadinessResponse(
    int ReadyObjects,
    int InProgressObjects,
    int BlockedObjects,
    IReadOnlyList<string> Blockers);

public sealed record WarehousemanPwaTaskDetailsResponse(
    Guid OrderId,
    string OrderNumber,
    string ExecutionDate,
    string Location,
    WarehousemanPwaTaskSummaryResponse WarehousemanTask,
    IReadOnlyList<WarehousemanPwaObjectListItemResponse> Objects);

public sealed record WarehousemanPwaObjectListItemResponse(
    Guid ObjectId,
    string Name,
    string Tag,
    string Status,
    string ReceiptSeriesStatus,
    string WarehouseReceiptGateStatus);

public sealed record ListWarehousemanPwaTasksQuery(OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class ListWarehousemanPwaTasksQueryHandler(IOrderWarehousemanPwaTasksReadPort repository)
    : IRequestHandler<ListWarehousemanPwaTasksQuery, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(ListWarehousemanPwaTasksQuery request, CancellationToken cancellationToken)
        => repository.ListWarehousemanTasks(request.Actor, cancellationToken);
}

public sealed record GetWarehousemanPwaTaskDetailsQuery(Guid OrderId, OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class GetWarehousemanPwaTaskDetailsQueryHandler(IOrderWarehousemanPwaTasksReadPort repository)
    : IRequestHandler<GetWarehousemanPwaTaskDetailsQuery, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(GetWarehousemanPwaTaskDetailsQuery request, CancellationToken cancellationToken)
        => repository.GetWarehousemanTaskDetails(request.OrderId, request.Actor, cancellationToken);
}
