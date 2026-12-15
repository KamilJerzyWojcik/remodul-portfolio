using System.Security.Claims;
using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;

namespace Remodul.Orders.Api;

[ApiController]
[Authorize(Policy = "CompanyOnly")]
[Route("api/pwa/coordinator/tasks")]
public sealed class CoordinatorPwaTasksController(
    ISender sender,
    IOrdersCoreAuthorizationService authorizationService) : ControllerBase
{
    private readonly ISender _sender = sender;
    private readonly IOrdersCoreAuthorizationService _authorizationService = authorizationService;

    [HttpGet]
    public async Task<IResult> List(CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
        {
            return PermissionDenied();
        }

        var result = await _sender.Send(new ListCoordinatorPwaTasksQuery(actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpGet("{orderId:guid}")]
    public async Task<IResult> Details(Guid orderId, CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
        {
            return PermissionDenied();
        }

        var result = await _sender.Send(new GetCoordinatorPwaTaskDetailsQuery(orderId, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    private async Task<OrdersActorContext?> ResolveActor(CancellationToken ct)
    {
        var accountIdClaim = User.FindFirstValue("sub") ?? User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (!Guid.TryParse(accountIdClaim, out var accountId))
        {
            return null;
        }

        return await _authorizationService.ResolveActor(accountId, ct);
    }

    private static IResult PermissionDenied()
        => Results.Json(
            new
            {
                code = "PERMISSION_DENIED",
                fieldErrors = Array.Empty<object>(),
            },
            statusCode: StatusCodes.Status403Forbidden);
}
