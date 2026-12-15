using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Remodul.Orders.Api;
using Remodul.Orders.Api.Contracts.OrdersV2;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.Workforce;

[ApiController]
[Authorize(Policy = "CompanyOnly")]
[Route("api/orders-v2")]
public sealed class OrdersV2WorkforceController(
    ISender sender,
    OrdersActorContextResolver actorContextResolver) : ControllerBase
{
    private readonly ISender _sender = sender;

    private static IResult PermissionDenied()
        => OrdersValidationProblemFactory.PermissionDenied();

    private async Task<OrdersActorContext?> ResolveActor(CancellationToken ct)
        => await actorContextResolver.Resolve(User, ct);

    [HttpGet("workers")]
    public async Task<IResult> ListWorkers(
        bool? includeInactive,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await _sender.Send(new ListWorkersQuery(includeInactive, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPost("workers")]
    public async Task<IResult> CreateWorker(
        CreateOrderV2WorkerRequest request,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await _sender.Send(new CreateWorkerCommand(
            request.FirstName,
            request.LastName,
            request.Phone,
            request.Email,
            actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPut("workers/{workerId:guid}")]
    public async Task<IResult> UpdateWorker(
        Guid workerId,
        UpdateOrderV2WorkerRequest request,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await _sender.Send(new UpdateWorkerCommand(
            workerId,
            request.FirstName,
            request.LastName,
            request.Phone,
            request.Email,
            actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPost("workers/{workerId:guid}/deactivate")]
    public async Task<IResult> DeactivateWorker(
        Guid workerId,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await _sender.Send(new DeactivateWorkerCommand(workerId, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPost("workers/{workerId:guid}/reset-password")]
    public async Task<IResult> ResetWorkerPassword(
        Guid workerId,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await _sender.Send(new ResetWorkerPasswordCommand(workerId, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpGet("subcontractor/workers")]
    public async Task<IResult> ListOwnWorkers(
        bool? includeInactive,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await _sender.Send(new ListOwnWorkersQuery(includeInactive, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPost("subcontractor/workers")]
    public async Task<IResult> CreateOwnWorker(
        CreateOrderV2WorkerRequest request,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await _sender.Send(new CreateOwnWorkerCommand(
            request.FirstName,
            request.LastName,
            request.Phone,
            request.Email,
            actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPut("subcontractor/workers/{workerId:guid}")]
    public async Task<IResult> UpdateOwnWorker(
        Guid workerId,
        UpdateOrderV2WorkerRequest request,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await _sender.Send(new UpdateOwnWorkerCommand(
            workerId,
            request.FirstName,
            request.LastName,
            request.Phone,
            request.Email,
            actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPost("subcontractor/workers/{workerId:guid}/deactivate")]
    public async Task<IResult> DeactivateOwnWorker(
        Guid workerId,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await _sender.Send(new DeactivateOwnWorkerCommand(workerId, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPost("subcontractor/workers/{workerId:guid}/reset-password")]
    public async Task<IResult> ResetOwnWorkerPassword(
        Guid workerId,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await _sender.Send(new ResetOwnWorkerPasswordCommand(workerId, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpGet("orders/{orderId:guid}/workers")]
    public async Task<IResult> ListOrderWorkers(
        Guid orderId,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await _sender.Send(new ListOrderWorkersQuery(orderId, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPost("orders/{orderId:guid}/workers")]
    public async Task<IResult> CreateOrderWorker(
        Guid orderId,
        CreateOrderV2WorkerRequest request,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await _sender.Send(new CreateOrderWorkerCommand(
            orderId,
            request.FirstName,
            request.LastName,
            request.Phone,
            request.Email,
            actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }
}
