using MediatR;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;

namespace Remodul.Orders.Application.UseCases.OrdersCore;

public sealed record GetWarehousemanObjectDetailQuery(
    Guid OrderId,
    Guid ObjectId,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class GetWarehousemanObjectDetailQueryHandler(IOrderDetailsReadPort repository)
    : IRequestHandler<GetWarehousemanObjectDetailQuery, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(GetWarehousemanObjectDetailQuery request, CancellationToken cancellationToken)
        => repository.GetWarehousemanObjectDetail(request.OrderId, request.ObjectId, request.Actor, cancellationToken);
}

public sealed record DownloadWarehousemanReceiptSlotPreviewQuery(
    Guid OrderId,
    Guid ObjectId,
    string SlotKey,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class DownloadWarehousemanReceiptSlotPreviewQueryHandler(IOrderWarehousemanReceiptReadPort repository)
    : IRequestHandler<DownloadWarehousemanReceiptSlotPreviewQuery, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(DownloadWarehousemanReceiptSlotPreviewQuery request, CancellationToken cancellationToken)
        => repository.DownloadReceiptSlotPreview(request.OrderId, request.ObjectId, request.SlotKey, request.Actor, cancellationToken);
}

public sealed record SaveWarehousemanReceiptSlotContentCommand(
    Guid OrderId,
    Guid ObjectId,
    string SlotKey,
    string ContentType,
    Stream Content,
    long? ContentLength,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class SaveWarehousemanReceiptSlotContentCommandHandler(IOrderWarehousemanReceiptWritePort repository)
    : IRequestHandler<SaveWarehousemanReceiptSlotContentCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(SaveWarehousemanReceiptSlotContentCommand request, CancellationToken cancellationToken)
        => repository.SaveReceiptSlotContent(
            request.OrderId,
            request.ObjectId,
            request.SlotKey.Trim(),
            request.ContentType.Trim(),
            request.Content,
            request.ContentLength,
            request.Actor,
            cancellationToken);
}

public sealed record CompleteWarehousemanTaskCommand(
    Guid OrderId,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class CompleteWarehousemanTaskCommandHandler(IOrderWarehousemanReceiptWritePort repository)
    : IRequestHandler<CompleteWarehousemanTaskCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(CompleteWarehousemanTaskCommand request, CancellationToken cancellationToken)
        => repository.CompleteTask(
            request.OrderId,
            request.Actor,
            cancellationToken);
}

public sealed record CancelWarehousemanTaskCommand(
    Guid OrderId,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class CancelWarehousemanTaskCommandHandler(IOrderWarehousemanReceiptWritePort repository)
    : IRequestHandler<CancelWarehousemanTaskCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(CancelWarehousemanTaskCommand request, CancellationToken cancellationToken)
        => repository.CancelTask(
            request.OrderId,
            request.Actor,
            cancellationToken);
}
