using MediatR;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;

namespace Remodul.Orders.Application.UseCases.RefactorPlan;

public sealed record DownloadOrderDocumentQuery(
    Guid OrderId,
    string DocumentType,
    string? Technology,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class DownloadOrderDocumentQueryHandler(
    IWorkDocumentationQueryPort workDocumentationQueryPort,
    ITechnicalDocumentsQueryPort technicalDocumentsQueryPort)
    : IRequestHandler<DownloadOrderDocumentQuery, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(DownloadOrderDocumentQuery request, CancellationToken cancellationToken)
    {
        var documentType = request.DocumentType.Trim().ToLowerInvariant();
        return documentType switch
        {
            "execution" or "executionworkDocumentation" =>
                workDocumentationQueryPort.DownloadGeneratedWorkDocumentationPdf(request.OrderId, request.Actor, cancellationToken),
            "technical" or "technicalpdf" =>
                technicalDocumentsQueryPort.DownloadTechnicalPdf(request.OrderId, (request.Technology ?? string.Empty).Trim(), request.Actor, cancellationToken),
            _ => Task.FromResult<OrdersUseCaseResult>(
                new OrdersUseCaseResult.Validation(new
                {
                    code = "VALIDATION_REQUIRED_FIELD",
                    fieldErrors = new[] { new { field = "documentType", message = "Unsupported value." } },
                })),
        };
    }
}

public sealed record GetPartnersQuery(
    bool? IncludeInactive,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class GetPartnersQueryHandler(IOrdersActorsQueryPort repository)
    : IRequestHandler<GetPartnersQuery, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(GetPartnersQuery request, CancellationToken cancellationToken)
        => repository.ListPartners(request.Actor, request.IncludeInactive, cancellationToken);
}

public sealed record ListWorkforceQuery(
    bool? IncludeInactive,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class ListWorkforceQueryHandler(IOrdersWorkforceQueryPort repository)
    : IRequestHandler<ListWorkforceQuery, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(ListWorkforceQuery request, CancellationToken cancellationToken)
        => repository.ListWorkers(request.Actor, request.IncludeInactive, cancellationToken);
}

public sealed record GetPlanningViewQuery(
    string From,
    string To,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class GetPlanningViewQueryHandler(IOrdersPlanningQueryPort repository)
    : IRequestHandler<GetPlanningViewQuery, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(GetPlanningViewQuery request, CancellationToken cancellationToken)
        => repository.GetPlanningCalendar(
            request.Actor,
            request.From.Trim(),
            request.To.Trim(),
            cancellationToken);
}

public sealed record SetCrewStatusCommand(
    Guid OrderId,
    Guid ForemanWorkerId,
    IReadOnlyList<Guid>? WorkerIds,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class SetCrewStatusCommandHandler(IOrderCommandStore repository)
    : IRequestHandler<SetCrewStatusCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(SetCrewStatusCommand request, CancellationToken cancellationToken)
        => repository.CompleteCrewBySubcontractor(
            request.OrderId,
            request.ForemanWorkerId,
            request.WorkerIds,
            request.Actor,
            cancellationToken);
}

public sealed record AddManagedUserCommand(
    string Role,
    string FirstName,
    string LastName,
    string Phone,
    string Email,
    string? Password,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class AddManagedUserCommandHandler(IOrdersActorsCommandPort repository)
    : IRequestHandler<AddManagedUserCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(AddManagedUserCommand request, CancellationToken cancellationToken)
        => request.Role.Trim().ToLowerInvariant() switch
        {
            "specialist" or "specjalista" =>
                repository.CreateSpecialist(request.FirstName, request.LastName, request.Phone, request.Email, request.Password, request.Actor, cancellationToken),
            "coordinator" or "koordynator" =>
                repository.CreateCoordinator(request.FirstName, request.LastName, request.Phone, request.Email, request.Password, request.Actor, cancellationToken),
            _ => Task.FromResult<OrdersUseCaseResult>(
                new OrdersUseCaseResult.Validation(new
                {
                    code = "VALIDATION_REQUIRED_FIELD",
                    fieldErrors = new[] { new { field = "role", message = "Unsupported value." } },
                })),
        };
}

public sealed record InviteManagedUserCommand(
    string Role,
    string FirstName,
    string LastName,
    string Phone,
    string Email,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class InviteManagedUserCommandHandler(IOrdersActorsCommandPort repository)
    : IRequestHandler<InviteManagedUserCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(InviteManagedUserCommand request, CancellationToken cancellationToken)
        => request.Role.Trim().ToLowerInvariant() switch
        {
            "specialist" or "specjalista" =>
                repository.CreateSpecialist(request.FirstName, request.LastName, request.Phone, request.Email, password: null, request.Actor, cancellationToken),
            "coordinator" or "koordynator" =>
                repository.CreateCoordinator(request.FirstName, request.LastName, request.Phone, request.Email, password: null, request.Actor, cancellationToken),
            _ => Task.FromResult<OrdersUseCaseResult>(
                new OrdersUseCaseResult.Validation(new
                {
                    code = "VALIDATION_REQUIRED_FIELD",
                    fieldErrors = new[] { new { field = "role", message = "Unsupported value." } },
                })),
        };
}
