using System.Text.Json.Nodes;
using MediatR;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Application.UseCases.OrdersCore;

public sealed record CreateOrderCommand(
    string OrderType,
    Guid ExecutorCompanyId,
    Guid PartnerId,
    string Location,
    string SapNumber,
    string ExecutionDate,
    bool? ExceptionMode,
    string? ExceptionJustification,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class CreateOrderCommandHandler(IOrderWritePort repository)
    : IRequestHandler<CreateOrderCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(CreateOrderCommand request, CancellationToken cancellationToken)
        => repository.CreateOrder(
            Normalize(request.OrderType),
            request.ExecutorCompanyId,
            request.PartnerId,
            Normalize(request.Location),
            Normalize(request.SapNumber),
            Normalize(request.ExecutionDate),
            request.ExceptionMode,
            NormalizeOptional(request.ExceptionJustification),
            request.Actor,
            cancellationToken);

    private static string Normalize(string value) => value.Trim();
    private static string? NormalizeOptional(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}

public sealed record UpdateOrderStageDataCommand(
    Guid OrderId,
    string Stage,
    JsonObject Payload,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class UpdateOrderStageDataCommandHandler(IOrderWritePort repository)
    : IRequestHandler<UpdateOrderStageDataCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(UpdateOrderStageDataCommand request, CancellationToken cancellationToken)
        => repository.UpdateStageData(request.OrderId, request.Stage.Trim(), request.Payload, request.Actor, cancellationToken);
}

public sealed record OrderWarehouseDeliveryObjectInput(
    Guid? ObjectId,
    string Name,
    int? Quantity = null,
    bool? TransportToWarehouse = null);

public sealed record OrderDisposalObject(string Name, int Quantity);

public sealed record ReplaceWarehouseDeliveryObjectsCommand(
    Guid OrderId,
    IReadOnlyList<OrderWarehouseDeliveryObjectInput> Items,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class ReplaceWarehouseDeliveryObjectsCommandHandler(IOrderWritePort repository)
    : IRequestHandler<ReplaceWarehouseDeliveryObjectsCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(ReplaceWarehouseDeliveryObjectsCommand request, CancellationToken cancellationToken)
    {
        var normalized = OrderWarehouseDeliveryObjectQuantityNormalizer.NormalizeDeliveryObjects(request.Items);
        if (normalized.Errors.Count > 0)
            return Task.FromResult(BadRequest("VALIDATION_REQUIRED_FIELD", normalized.Errors));

        return repository.ReplaceWarehouseDeliveryObjects(
            request.OrderId,
            normalized.Items,
            normalized.DisposalItems,
            request.Actor,
            cancellationToken);
    }

    private static OrdersUseCaseResult BadRequest(
        string code,
        IReadOnlyList<OrderWarehouseObjectsValidationError> fieldErrors)
        => new OrdersUseCaseResult.Validation(new
        {
            code,
            fieldErrors = fieldErrors.Select(x => new { field = x.Field, message = x.Message }).ToArray(),
        });
}

public sealed record TransitionOrderStatusCommand(
    Guid OrderId,
    OrderTransitionAction Action,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class TransitionOrderStatusCommandHandler(IOrderTransitionPort repository)
    : IRequestHandler<TransitionOrderStatusCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(TransitionOrderStatusCommand request, CancellationToken cancellationToken)
        => repository.TransitionOrderStatus(request.OrderId, request.Action, request.Actor, cancellationToken);
}

public sealed record DecideOrderExceptionCommand(
    Guid OrderId,
    OrderExceptionDecision Decision,
    string? Reason,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class DecideOrderExceptionCommandHandler(IOrderExceptionDecisionPort repository)
    : IRequestHandler<DecideOrderExceptionCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(DecideOrderExceptionCommand request, CancellationToken cancellationToken)
        => repository.DecideException(
            request.OrderId,
            request.Decision,
            string.IsNullOrWhiteSpace(request.Reason) ? null : request.Reason.Trim(),
            request.Actor,
            cancellationToken);
}

public sealed record AssignSubcontractorCommand(
    Guid OrderId,
    Guid SubcontractorId,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class AssignSubcontractorCommandHandler(IOrderCommandStore repository)
    : IRequestHandler<AssignSubcontractorCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(AssignSubcontractorCommand request, CancellationToken cancellationToken)
        => repository.AssignSubcontractor(request.OrderId, request.SubcontractorId, request.Actor, cancellationToken);
}

public sealed record RevokeSubcontractorAssignmentCommand(
    Guid OrderId,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class RevokeSubcontractorAssignmentCommandHandler(IOrderCommandStore repository)
    : IRequestHandler<RevokeSubcontractorAssignmentCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(RevokeSubcontractorAssignmentCommand request, CancellationToken cancellationToken)
        => repository.RevokeSubcontractorAssignment(request.OrderId, request.Actor, cancellationToken);
}

public sealed record CompleteCrewBySubcontractorCommand(
    Guid OrderId,
    Guid ForemanWorkerId,
    IReadOnlyList<Guid>? WorkerIds,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class CompleteCrewBySubcontractorCommandHandler(IOrderCommandStore repository)
    : IRequestHandler<CompleteCrewBySubcontractorCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(CompleteCrewBySubcontractorCommand request, CancellationToken cancellationToken)
        => repository.CompleteCrewBySubcontractor(
            request.OrderId,
            request.ForemanWorkerId,
            request.WorkerIds,
            request.Actor,
            cancellationToken);
}
