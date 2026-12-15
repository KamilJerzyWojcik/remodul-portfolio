using MediatR;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;

namespace Remodul.Orders.Application.UseCases.Actors;

public sealed record ListExecutorCompaniesQuery(OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;
public sealed class ListExecutorCompaniesQueryHandler(IOrdersActorsQueryPort repository) : IRequestHandler<ListExecutorCompaniesQuery, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(ListExecutorCompaniesQuery request, CancellationToken cancellationToken)
        => repository.ListExecutorCompanies(request.Actor, cancellationToken);
}

public sealed record ListPartnersQuery(bool? IncludeInactive, OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;
public sealed class ListPartnersQueryHandler(IOrdersActorsQueryPort repository) : IRequestHandler<ListPartnersQuery, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(ListPartnersQuery request, CancellationToken cancellationToken)
        => repository.ListPartners(request.Actor, request.IncludeInactive, cancellationToken);
}

public sealed record CreatePartnerCommand(
    string FirstName,
    string LastName,
    string Phone,
    string Email,
    string? Password,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class CreatePartnerCommandHandler(IOrdersActorsCommandPort repository) : IRequestHandler<CreatePartnerCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(CreatePartnerCommand request, CancellationToken cancellationToken)
        => repository.CreatePartner(
            OrdersActorsText.Normalize(request.FirstName),
            OrdersActorsText.Normalize(request.LastName),
            OrdersActorsText.Normalize(request.Phone),
            OrdersActorsText.Normalize(request.Email),
            OrdersActorsText.NormalizeOptional(request.Password),
            request.Actor,
            cancellationToken);
}

public sealed record UpdatePartnerCommand(
    Guid PartnerId,
    string FirstName,
    string LastName,
    string Phone,
    string Email,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class UpdatePartnerCommandHandler(IOrdersActorsCommandPort repository) : IRequestHandler<UpdatePartnerCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(UpdatePartnerCommand request, CancellationToken cancellationToken)
        => repository.UpdatePartner(
            request.PartnerId,
            OrdersActorsText.Normalize(request.FirstName),
            OrdersActorsText.Normalize(request.LastName),
            OrdersActorsText.Normalize(request.Phone),
            OrdersActorsText.Normalize(request.Email),
            request.Actor,
            cancellationToken);
}

public sealed record DeactivatePartnerCommand(Guid PartnerId, OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;
public sealed class DeactivatePartnerCommandHandler(IOrdersActorsCommandPort repository) : IRequestHandler<DeactivatePartnerCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(DeactivatePartnerCommand request, CancellationToken cancellationToken)
        => repository.DeactivatePartner(request.PartnerId, request.Actor, cancellationToken);
}

public sealed record ResetPartnerPasswordCommand(Guid PartnerId, OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;
public sealed class ResetPartnerPasswordCommandHandler(IOrdersActorsCommandPort repository) : IRequestHandler<ResetPartnerPasswordCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(ResetPartnerPasswordCommand request, CancellationToken cancellationToken)
        => repository.ResetPartnerPassword(request.PartnerId, request.Actor, cancellationToken);
}

public sealed record ListWarehousemenQuery(bool? IncludeInactive, OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;
public sealed class ListWarehousemenQueryHandler(IOrdersActorsQueryPort repository) : IRequestHandler<ListWarehousemenQuery, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(ListWarehousemenQuery request, CancellationToken cancellationToken)
        => repository.ListWarehousemen(request.Actor, request.IncludeInactive, cancellationToken);
}

public sealed record CreateWarehousemanCommand(
    string FirstName,
    string LastName,
    string Phone,
    string Email,
    string? Password,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class CreateWarehousemanCommandHandler(IOrdersActorsCommandPort repository) : IRequestHandler<CreateWarehousemanCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(CreateWarehousemanCommand request, CancellationToken cancellationToken)
        => repository.CreateWarehouseman(
            OrdersActorsText.Normalize(request.FirstName),
            OrdersActorsText.Normalize(request.LastName),
            OrdersActorsText.Normalize(request.Phone),
            OrdersActorsText.Normalize(request.Email),
            OrdersActorsText.NormalizeOptional(request.Password),
            request.Actor,
            cancellationToken);
}

public sealed record UpdateWarehousemanCommand(
    Guid WarehousemanId,
    string FirstName,
    string LastName,
    string Phone,
    string Email,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class UpdateWarehousemanCommandHandler(IOrdersActorsCommandPort repository) : IRequestHandler<UpdateWarehousemanCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(UpdateWarehousemanCommand request, CancellationToken cancellationToken)
        => repository.UpdateWarehouseman(
            request.WarehousemanId,
            OrdersActorsText.Normalize(request.FirstName),
            OrdersActorsText.Normalize(request.LastName),
            OrdersActorsText.Normalize(request.Phone),
            OrdersActorsText.Normalize(request.Email),
            request.Actor,
            cancellationToken);
}

public sealed record DeactivateWarehousemanCommand(Guid WarehousemanId, OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;
public sealed class DeactivateWarehousemanCommandHandler(IOrdersActorsCommandPort repository) : IRequestHandler<DeactivateWarehousemanCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(DeactivateWarehousemanCommand request, CancellationToken cancellationToken)
        => repository.DeactivateWarehouseman(request.WarehousemanId, request.Actor, cancellationToken);
}

public sealed record ResetWarehousemanPasswordCommand(Guid WarehousemanId, OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;
public sealed class ResetWarehousemanPasswordCommandHandler(IOrdersActorsCommandPort repository) : IRequestHandler<ResetWarehousemanPasswordCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(ResetWarehousemanPasswordCommand request, CancellationToken cancellationToken)
        => repository.ResetWarehousemanPassword(request.WarehousemanId, request.Actor, cancellationToken);
}

public sealed record ListSpecialistsQuery(bool? IncludeInactive, OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;
public sealed class ListSpecialistsQueryHandler(IOrdersActorsQueryPort repository) : IRequestHandler<ListSpecialistsQuery, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(ListSpecialistsQuery request, CancellationToken cancellationToken)
        => repository.ListSpecialists(request.Actor, request.IncludeInactive, cancellationToken);
}

public sealed record CreateSpecialistCommand(string FirstName, string LastName, string Phone, string Email, string? Password, OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;
public sealed class CreateSpecialistCommandHandler(IOrdersActorsCommandPort repository) : IRequestHandler<CreateSpecialistCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(CreateSpecialistCommand request, CancellationToken cancellationToken)
        => repository.CreateSpecialist(
            OrdersActorsText.Normalize(request.FirstName),
            OrdersActorsText.Normalize(request.LastName),
            OrdersActorsText.Normalize(request.Phone),
            OrdersActorsText.Normalize(request.Email),
            OrdersActorsText.NormalizeOptional(request.Password),
            request.Actor,
            cancellationToken);
}

public sealed record UpdateSpecialistCommand(Guid AccountId, string FirstName, string LastName, string Phone, string Email, OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;
public sealed class UpdateSpecialistCommandHandler(IOrdersActorsCommandPort repository) : IRequestHandler<UpdateSpecialistCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(UpdateSpecialistCommand request, CancellationToken cancellationToken)
        => repository.UpdateSpecialist(
            request.AccountId,
            OrdersActorsText.Normalize(request.FirstName),
            OrdersActorsText.Normalize(request.LastName),
            OrdersActorsText.Normalize(request.Phone),
            OrdersActorsText.Normalize(request.Email),
            request.Actor,
            cancellationToken);
}

public sealed record ResetSpecialistPasswordCommand(Guid AccountId, OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;
public sealed class ResetSpecialistPasswordCommandHandler(IOrdersActorsCommandPort repository) : IRequestHandler<ResetSpecialistPasswordCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(ResetSpecialistPasswordCommand request, CancellationToken cancellationToken)
        => repository.ResetSpecialistPassword(request.AccountId, request.Actor, cancellationToken);
}

public sealed record DeactivateSpecialistCommand(Guid AccountId, OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;
public sealed class DeactivateSpecialistCommandHandler(IOrdersActorsCommandPort repository) : IRequestHandler<DeactivateSpecialistCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(DeactivateSpecialistCommand request, CancellationToken cancellationToken)
        => repository.DeactivateSpecialist(request.AccountId, request.Actor, cancellationToken);
}

public sealed record ListCoordinatorsQuery(bool? IncludeInactive, OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;
public sealed class ListCoordinatorsQueryHandler(IOrdersActorsQueryPort repository) : IRequestHandler<ListCoordinatorsQuery, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(ListCoordinatorsQuery request, CancellationToken cancellationToken)
        => repository.ListCoordinators(request.Actor, request.IncludeInactive, cancellationToken);
}

public sealed record CreateCoordinatorCommand(string FirstName, string LastName, string Phone, string Email, string? Password, OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;
public sealed class CreateCoordinatorCommandHandler(IOrdersActorsCommandPort repository) : IRequestHandler<CreateCoordinatorCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(CreateCoordinatorCommand request, CancellationToken cancellationToken)
        => repository.CreateCoordinator(
            OrdersActorsText.Normalize(request.FirstName),
            OrdersActorsText.Normalize(request.LastName),
            OrdersActorsText.Normalize(request.Phone),
            OrdersActorsText.Normalize(request.Email),
            OrdersActorsText.NormalizeOptional(request.Password),
            request.Actor,
            cancellationToken);
}

public sealed record UpdateCoordinatorCommand(Guid AccountId, string FirstName, string LastName, string Phone, string Email, OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;
public sealed class UpdateCoordinatorCommandHandler(IOrdersActorsCommandPort repository) : IRequestHandler<UpdateCoordinatorCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(UpdateCoordinatorCommand request, CancellationToken cancellationToken)
        => repository.UpdateCoordinator(
            request.AccountId,
            OrdersActorsText.Normalize(request.FirstName),
            OrdersActorsText.Normalize(request.LastName),
            OrdersActorsText.Normalize(request.Phone),
            OrdersActorsText.Normalize(request.Email),
            request.Actor,
            cancellationToken);
}

public sealed record ResetCoordinatorPasswordCommand(Guid AccountId, OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;
public sealed class ResetCoordinatorPasswordCommandHandler(IOrdersActorsCommandPort repository) : IRequestHandler<ResetCoordinatorPasswordCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(ResetCoordinatorPasswordCommand request, CancellationToken cancellationToken)
        => repository.ResetCoordinatorPassword(request.AccountId, request.Actor, cancellationToken);
}

public sealed record DeactivateCoordinatorCommand(Guid AccountId, OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;
public sealed class DeactivateCoordinatorCommandHandler(IOrdersActorsCommandPort repository) : IRequestHandler<DeactivateCoordinatorCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(DeactivateCoordinatorCommand request, CancellationToken cancellationToken)
        => repository.DeactivateCoordinator(request.AccountId, request.Actor, cancellationToken);
}

public sealed record ListSubcontractorsQuery(bool? IncludeInactive, OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;
public sealed class ListSubcontractorsQueryHandler(IOrdersActorsQueryPort repository) : IRequestHandler<ListSubcontractorsQuery, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(ListSubcontractorsQuery request, CancellationToken cancellationToken)
        => repository.ListSubcontractors(request.Actor, request.IncludeInactive, cancellationToken);
}

public sealed record CreateSubcontractorCommand(string FirstName, string LastName, string Phone, string Email, string? Password, OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;
public sealed class CreateSubcontractorCommandHandler(IOrdersActorsCommandPort repository) : IRequestHandler<CreateSubcontractorCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(CreateSubcontractorCommand request, CancellationToken cancellationToken)
        => repository.CreateSubcontractor(
            OrdersActorsText.Normalize(request.FirstName),
            OrdersActorsText.Normalize(request.LastName),
            OrdersActorsText.Normalize(request.Phone),
            OrdersActorsText.Normalize(request.Email),
            OrdersActorsText.NormalizeOptional(request.Password),
            request.Actor,
            cancellationToken);
}

public sealed record UpdateSubcontractorCommand(Guid SubcontractorId, string FirstName, string LastName, string Phone, string Email, OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;
public sealed class UpdateSubcontractorCommandHandler(IOrdersActorsCommandPort repository) : IRequestHandler<UpdateSubcontractorCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(UpdateSubcontractorCommand request, CancellationToken cancellationToken)
        => repository.UpdateSubcontractor(
            request.SubcontractorId,
            OrdersActorsText.Normalize(request.FirstName),
            OrdersActorsText.Normalize(request.LastName),
            OrdersActorsText.Normalize(request.Phone),
            OrdersActorsText.Normalize(request.Email),
            request.Actor,
            cancellationToken);
}

public sealed record ResetSubcontractorPasswordCommand(Guid SubcontractorId, OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;
public sealed class ResetSubcontractorPasswordCommandHandler(IOrdersActorsCommandPort repository) : IRequestHandler<ResetSubcontractorPasswordCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(ResetSubcontractorPasswordCommand request, CancellationToken cancellationToken)
        => repository.ResetSubcontractorPassword(request.SubcontractorId, request.Actor, cancellationToken);
}

public sealed record DeactivateSubcontractorCommand(Guid SubcontractorId, OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;
public sealed class DeactivateSubcontractorCommandHandler(IOrdersActorsCommandPort repository) : IRequestHandler<DeactivateSubcontractorCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(DeactivateSubcontractorCommand request, CancellationToken cancellationToken)
        => repository.DeactivateSubcontractor(request.SubcontractorId, request.Actor, cancellationToken);
}

internal static class OrdersActorsText
{
    public static string Normalize(string value) => value.Trim();
    public static string? NormalizeOptional(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}
