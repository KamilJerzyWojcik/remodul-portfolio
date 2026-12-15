namespace Remodul.Orders.Application.UseCases;

public sealed record CreateOrderCommand(
    Guid ExecutorCompanyId,
    Guid PartnerId,
    string Location,
    string SapNumber,
    DateOnly ExecutionDate,
    string OrderType);

public sealed record CreateOrderResult(Guid OrderId);

public interface ICreateOrder
{
    Task<CreateOrderResult> Handle(CreateOrderCommand command, CancellationToken ct);
}

public sealed record UpdateOrderStageDataCommand(Guid OrderId, string Stage, string PayloadJson);

public interface IUpdateOrderStageData
{
    Task Handle(UpdateOrderStageDataCommand command, CancellationToken ct);
}

public sealed record TransitionOrderStatusCommand(Guid OrderId, string Action, string ActorRole);

public interface ITransitionOrderStatus
{
    Task Handle(TransitionOrderStatusCommand command, CancellationToken ct);
}

public sealed record DecideOrderExceptionCommand(Guid OrderId, bool Approved, string? Note);

public interface IDecideOrderException
{
    Task Handle(DecideOrderExceptionCommand command, CancellationToken ct);
}

public sealed record AssignSubcontractorCommand(Guid OrderId, Guid SubcontractorId);

public interface IAssignSubcontractor
{
    Task Handle(AssignSubcontractorCommand command, CancellationToken ct);
}

public sealed record RevokeSubcontractorAssignmentCommand(Guid OrderId);

public interface IRevokeSubcontractorAssignment
{
    Task Handle(RevokeSubcontractorAssignmentCommand command, CancellationToken ct);
}

public sealed record CompleteCrewBySubcontractorCommand(Guid OrderId, Guid ForemanWorkerId, IReadOnlyList<Guid> WorkerIds);

public interface ICompleteCrewBySubcontractor
{
    Task Handle(CompleteCrewBySubcontractorCommand command, CancellationToken ct);
}
