using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Remodul.Orders.Api;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.PlanningAndNotifications;

[ApiController]
[Authorize(Policy = "CompanyOnly")]
[Route("api/orders-v2")]
public sealed class OrdersV2PlanningController(
    ISender sender,
    OrdersActorContextResolver actorContextResolver) : ControllerBase
{
    private readonly ISender _sender = sender;

    private static IResult PermissionDenied()
        => OrdersValidationProblemFactory.PermissionDenied();

    private async Task<OrdersActorContext?> ResolveActor(CancellationToken ct)
        => await actorContextResolver.Resolve(User, ct);

    [HttpGet("order-date-availability")]
    public async Task<IResult> GetOrderDateAvailability(
        Guid executorCompanyId,
        string from,
        string to,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await _sender.Send(new GetOrderDateAvailabilityCommand(executorCompanyId, from, to, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpGet("planning/calendar")]
    public async Task<IResult> GetPlanningCalendar(
        string from,
        string to,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await _sender.Send(new GetPlanningCalendarQuery(from, to, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpGet("planning/coordinator-board")]
    public async Task<IResult> GetCoordinatorBoard(
        string from,
        int? days,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await _sender.Send(
            new GetCoordinatorBoardQuery(from, days ?? 14, actor),
            ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpGet("planning/coordinator-cro")]
    public async Task<IResult> GetCoordinatorCroBoard(
        string from,
        string to,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await _sender.Send(new GetCoordinatorCroBoardQuery(from, to, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpGet("planning/calendar/future")]
    public async Task<IResult> GetPlanningCalendarFuture(
        string from,
        int? limit,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await _sender.Send(new GetPlanningCalendarFutureQuery(from, limit, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }
}
