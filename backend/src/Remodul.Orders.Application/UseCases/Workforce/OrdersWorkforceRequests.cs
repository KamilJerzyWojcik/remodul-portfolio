using MediatR;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;

namespace Remodul.Orders.Application.UseCases.Workforce;

public sealed record ListWorkersQuery(bool? IncludeInactive, OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;
public sealed class ListWorkersQueryHandler(IOrdersWorkforceQueryPort repository) : IRequestHandler<ListWorkersQuery, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(ListWorkersQuery request, CancellationToken cancellationToken)
        => repository.ListWorkers(request.Actor, request.IncludeInactive, cancellationToken);
}

public sealed record CreateWorkerCommand(string FirstName, string LastName, string Phone, string Email, OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;
public sealed class CreateWorkerCommandHandler(IOrdersWorkforceCommandPort repository) : IRequestHandler<CreateWorkerCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(CreateWorkerCommand request, CancellationToken cancellationToken)
        => repository.CreateWorker(
            OrdersWorkforceText.Normalize(request.FirstName),
            OrdersWorkforceText.Normalize(request.LastName),
            OrdersWorkforceText.Normalize(request.Phone),
            OrdersWorkforceText.Normalize(request.Email),
            request.Actor,
            cancellationToken);
}

public sealed record UpdateWorkerCommand(Guid WorkerId, string FirstName, string LastName, string Phone, string Email, OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;
public sealed class UpdateWorkerCommandHandler(IOrdersWorkforceCommandPort repository) : IRequestHandler<UpdateWorkerCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(UpdateWorkerCommand request, CancellationToken cancellationToken)
        => repository.UpdateWorker(
            request.WorkerId,
            OrdersWorkforceText.Normalize(request.FirstName),
            OrdersWorkforceText.Normalize(request.LastName),
            OrdersWorkforceText.Normalize(request.Phone),
            OrdersWorkforceText.Normalize(request.Email),
            request.Actor,
            cancellationToken);
}

public sealed record DeactivateWorkerCommand(Guid WorkerId, OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;
public sealed class DeactivateWorkerCommandHandler(IOrdersWorkforceCommandPort repository) : IRequestHandler<DeactivateWorkerCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(DeactivateWorkerCommand request, CancellationToken cancellationToken)
        => repository.DeactivateWorker(request.WorkerId, request.Actor, cancellationToken);
}

public sealed record ResetWorkerPasswordCommand(Guid WorkerId, OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;
public sealed class ResetWorkerPasswordCommandHandler(IOrdersWorkforceCommandPort repository) : IRequestHandler<ResetWorkerPasswordCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(ResetWorkerPasswordCommand request, CancellationToken cancellationToken)
        => repository.ResetWorkerPassword(request.WorkerId, request.Actor, cancellationToken);
}

public sealed record ListOwnWorkersQuery(bool? IncludeInactive, OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;
public sealed class ListOwnWorkersQueryHandler(IOrdersWorkforceQueryPort repository) : IRequestHandler<ListOwnWorkersQuery, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(ListOwnWorkersQuery request, CancellationToken cancellationToken)
        => repository.ListOwnWorkers(request.Actor, request.IncludeInactive, cancellationToken);
}

public sealed record CreateOwnWorkerCommand(string FirstName, string LastName, string Phone, string Email, OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;
public sealed class CreateOwnWorkerCommandHandler(IOrdersWorkforceCommandPort repository) : IRequestHandler<CreateOwnWorkerCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(CreateOwnWorkerCommand request, CancellationToken cancellationToken)
        => repository.CreateOwnWorker(
            OrdersWorkforceText.Normalize(request.FirstName),
            OrdersWorkforceText.Normalize(request.LastName),
            OrdersWorkforceText.Normalize(request.Phone),
            OrdersWorkforceText.Normalize(request.Email),
            request.Actor,
            cancellationToken);
}

public sealed record UpdateOwnWorkerCommand(Guid WorkerId, string FirstName, string LastName, string Phone, string Email, OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;
public sealed class UpdateOwnWorkerCommandHandler(IOrdersWorkforceCommandPort repository) : IRequestHandler<UpdateOwnWorkerCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(UpdateOwnWorkerCommand request, CancellationToken cancellationToken)
        => repository.UpdateOwnWorker(
            request.WorkerId,
            OrdersWorkforceText.Normalize(request.FirstName),
            OrdersWorkforceText.Normalize(request.LastName),
            OrdersWorkforceText.Normalize(request.Phone),
            OrdersWorkforceText.Normalize(request.Email),
            request.Actor,
            cancellationToken);
}

public sealed record DeactivateOwnWorkerCommand(Guid WorkerId, OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;
public sealed class DeactivateOwnWorkerCommandHandler(IOrdersWorkforceCommandPort repository) : IRequestHandler<DeactivateOwnWorkerCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(DeactivateOwnWorkerCommand request, CancellationToken cancellationToken)
        => repository.DeactivateOwnWorker(request.WorkerId, request.Actor, cancellationToken);
}

public sealed record ResetOwnWorkerPasswordCommand(Guid WorkerId, OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;
public sealed class ResetOwnWorkerPasswordCommandHandler(IOrdersWorkforceCommandPort repository) : IRequestHandler<ResetOwnWorkerPasswordCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(ResetOwnWorkerPasswordCommand request, CancellationToken cancellationToken)
        => repository.ResetOwnWorkerPassword(request.WorkerId, request.Actor, cancellationToken);
}

public sealed record ListOrderWorkersQuery(Guid OrderId, OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;
public sealed class ListOrderWorkersQueryHandler(IOrdersWorkforceQueryPort repository) : IRequestHandler<ListOrderWorkersQuery, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(ListOrderWorkersQuery request, CancellationToken cancellationToken)
        => repository.ListOrderWorkers(request.OrderId, request.Actor, cancellationToken);
}

public sealed record CreateOrderWorkerCommand(Guid OrderId, string FirstName, string LastName, string Phone, string Email, OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;
public sealed class CreateOrderWorkerCommandHandler(IOrdersWorkforceCommandPort repository) : IRequestHandler<CreateOrderWorkerCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(CreateOrderWorkerCommand request, CancellationToken cancellationToken)
        => repository.CreateOrderWorker(
            request.OrderId,
            OrdersWorkforceText.Normalize(request.FirstName),
            OrdersWorkforceText.Normalize(request.LastName),
            OrdersWorkforceText.Normalize(request.Phone),
            OrdersWorkforceText.Normalize(request.Email),
            request.Actor,
            cancellationToken);
}

internal static class OrdersWorkforceText
{
    public static string Normalize(string value) => value.Trim();
}
