using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Remodul.Collaboration.Api.Support;
using Remodul.Collaboration.Application.Dashboard;

namespace Remodul.Collaboration.Api;

[ApiController]
[Authorize(Policy = "CompanyOnly")]
[Route("api/dashboard")]
public sealed class DashboardController : ControllerBase
{
    [HttpGet("events")]
    public async Task<IResult> GetEvents(
        [FromServices] GetDashboardEvents getEvents,
        CancellationToken ct)
    {
        var accountId = ApiCallerContext.GetAccountId(User);
        var events = await getEvents.Handle(accountId, ct);

        return Results.Ok(events.Select(x => new
        {
            eventId = x.EventId,
            occurredAt = x.OccurredAt,
            eventType = x.EventType.ToString(),
            payloadJson = x.PayloadJson,
        }));
    }
}
