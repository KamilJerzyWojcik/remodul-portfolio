using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;

namespace Remodul.Orders.Api;

[ApiController]
[Authorize(Policy = "CompanyOnly")]
[Route("api/orders-v2/realtime")]
public sealed class OrdersV2RealtimeController(
    OrdersActorContextResolver actorContextResolver,
    IOrdersRealtimeEventStore realtimeEventStore) : ControllerBase
{
    private const int MaxCatchUpEvents = 100;
    private readonly IOrdersRealtimeEventStore _realtimeEventStore = realtimeEventStore;

    [HttpGet("events")]
    public async Task<IResult> ListEvents([FromQuery] long afterEventId, CancellationToken ct)
    {
        if (afterEventId < 0)
        {
            return Results.Json(
                new
                {
                    code = "VALIDATION_REQUIRED_FIELD",
                    fieldErrors = new[] { new { field = "afterEventId", message = "Must be greater than or equal to 0." } },
                },
                statusCode: StatusCodes.Status400BadRequest);
        }

        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var events = await _realtimeEventStore.ListVisibleForActor(actor, afterEventId, MaxCatchUpEvents, ct);
        return Results.Ok(events);
    }

    private async Task<OrdersActorContext?> ResolveActor(CancellationToken ct)
        => await actorContextResolver.Resolve(User, ct);

    private static IResult PermissionDenied()
        => OrdersValidationProblemFactory.PermissionDenied();
}
