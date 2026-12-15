using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Remodul.Orders.Api;
using Remodul.Orders.Api.Contracts.OrdersV2;
using Remodul.Orders.Application.UseCases.Actors;
using Remodul.Orders.Application.UseCases.Common;

[ApiController]
[Authorize(Policy = "CompanyOnly")]
[Route("api/orders-v2")]
public sealed class OrdersV2ActorsController(
    ISender sender,
    OrdersActorContextResolver actorContextResolver) : ControllerBase
{
    private readonly ISender _sender = sender;

    private static IResult PermissionDenied()
        => OrdersValidationProblemFactory.PermissionDenied();

    private async Task<OrdersActorContext?> ResolveActor(CancellationToken ct)
        => await actorContextResolver.Resolve(User, ct);

    [HttpGet("executor-companies")]
    public async Task<IResult> ListExecutorCompanies(CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await _sender.Send(new ListExecutorCompaniesQuery(actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpGet("partners")]
    public async Task<IResult> ListPartners(
        bool? includeInactive,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await _sender.Send(new ListPartnersQuery(includeInactive, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPost("partners")]
    public async Task<IResult> CreatePartner(
        CreateOrderV2PartnerRequest request,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await _sender.Send(new CreatePartnerCommand(
            request.FirstName,
            request.LastName,
            request.Phone,
            request.Email,
            request.Password,
            actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPut("partners/{partnerId:guid}")]
    public async Task<IResult> UpdatePartner(
        Guid partnerId,
        UpdateOrderV2PartnerRequest request,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await _sender.Send(new UpdatePartnerCommand(
            partnerId,
            request.FirstName,
            request.LastName,
            request.Phone,
            request.Email,
            actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPost("partners/{partnerId:guid}/deactivate")]
    public async Task<IResult> DeactivatePartner(
        Guid partnerId,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await _sender.Send(new DeactivatePartnerCommand(partnerId, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPost("partners/{partnerId:guid}/reset-password")]
    public async Task<IResult> ResetPartnerPassword(
        Guid partnerId,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await _sender.Send(new ResetPartnerPasswordCommand(partnerId, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpGet("warehousemen")]
    public async Task<IResult> ListWarehousemen(
        bool? includeInactive,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await _sender.Send(new ListWarehousemenQuery(includeInactive, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPost("warehousemen")]
    public async Task<IResult> CreateWarehouseman(
        CreateOrderV2WarehousemanRequest request,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await _sender.Send(new CreateWarehousemanCommand(
            request.FirstName,
            request.LastName,
            request.Phone,
            request.Email,
            request.Password,
            actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPut("warehousemen/{warehousemanId:guid}")]
    public async Task<IResult> UpdateWarehouseman(
        Guid warehousemanId,
        UpdateOrderV2WarehousemanRequest request,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await _sender.Send(new UpdateWarehousemanCommand(
            warehousemanId,
            request.FirstName,
            request.LastName,
            request.Phone,
            request.Email,
            actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPost("warehousemen/{warehousemanId:guid}/deactivate")]
    public async Task<IResult> DeactivateWarehouseman(
        Guid warehousemanId,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await _sender.Send(new DeactivateWarehousemanCommand(warehousemanId, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPost("warehousemen/{warehousemanId:guid}/reset-password")]
    public async Task<IResult> ResetWarehousemanPassword(
        Guid warehousemanId,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await _sender.Send(new ResetWarehousemanPasswordCommand(warehousemanId, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpGet("specialists")]
    public async Task<IResult> ListSpecialists(
        bool? includeInactive,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await _sender.Send(new ListSpecialistsQuery(includeInactive, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPost("specialists")]
    public async Task<IResult> CreateSpecialist(
        CreateOrderV2ManagedUserRequest request,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await _sender.Send(new CreateSpecialistCommand(
            request.FirstName,
            request.LastName,
            request.Phone,
            request.Email,
            request.Password,
            actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPut("specialists/{accountId:guid}")]
    public async Task<IResult> UpdateSpecialist(
        Guid accountId,
        UpdateOrderV2ManagedUserRequest request,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await _sender.Send(new UpdateSpecialistCommand(
            accountId,
            request.FirstName,
            request.LastName,
            request.Phone,
            request.Email,
            actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPost("specialists/{accountId:guid}/reset-password")]
    public async Task<IResult> ResetSpecialistPassword(
        Guid accountId,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await _sender.Send(new ResetSpecialistPasswordCommand(accountId, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPost("specialists/{accountId:guid}/deactivate")]
    public async Task<IResult> DeactivateSpecialist(
        Guid accountId,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await _sender.Send(new DeactivateSpecialistCommand(accountId, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpGet("coordinators")]
    public async Task<IResult> ListCoordinators(
        bool? includeInactive,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await _sender.Send(new ListCoordinatorsQuery(includeInactive, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPost("coordinators")]
    public async Task<IResult> CreateCoordinator(
        CreateOrderV2ManagedUserRequest request,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await _sender.Send(new CreateCoordinatorCommand(
            request.FirstName,
            request.LastName,
            request.Phone,
            request.Email,
            request.Password,
            actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPut("coordinators/{accountId:guid}")]
    public async Task<IResult> UpdateCoordinator(
        Guid accountId,
        UpdateOrderV2ManagedUserRequest request,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await _sender.Send(new UpdateCoordinatorCommand(
            accountId,
            request.FirstName,
            request.LastName,
            request.Phone,
            request.Email,
            actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPost("coordinators/{accountId:guid}/reset-password")]
    public async Task<IResult> ResetCoordinatorPassword(
        Guid accountId,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await _sender.Send(new ResetCoordinatorPasswordCommand(accountId, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPost("coordinators/{accountId:guid}/deactivate")]
    public async Task<IResult> DeactivateCoordinator(
        Guid accountId,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await _sender.Send(new DeactivateCoordinatorCommand(accountId, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpGet("subcontractors")]
    public async Task<IResult> ListSubcontractors(
        bool? includeInactive,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await _sender.Send(new ListSubcontractorsQuery(includeInactive, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPost("subcontractors")]
    public async Task<IResult> CreateSubcontractor(
        CreateOrderV2SubcontractorRequest request,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await _sender.Send(new CreateSubcontractorCommand(
            request.FirstName,
            request.LastName,
            request.Phone,
            request.Email,
            request.Password,
            actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPut("subcontractors/{subcontractorId:guid}")]
    public async Task<IResult> UpdateSubcontractor(
        Guid subcontractorId,
        UpdateOrderV2SubcontractorRequest request,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await _sender.Send(new UpdateSubcontractorCommand(
            subcontractorId,
            request.FirstName,
            request.LastName,
            request.Phone,
            request.Email,
            actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPost("subcontractors/{subcontractorId:guid}/reset-password")]
    public async Task<IResult> ResetSubcontractorPassword(
        Guid subcontractorId,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await _sender.Send(new ResetSubcontractorPasswordCommand(subcontractorId, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPost("subcontractors/{subcontractorId:guid}/deactivate")]
    public async Task<IResult> DeactivateSubcontractor(
        Guid subcontractorId,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await _sender.Send(new DeactivateSubcontractorCommand(subcontractorId, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }
}
