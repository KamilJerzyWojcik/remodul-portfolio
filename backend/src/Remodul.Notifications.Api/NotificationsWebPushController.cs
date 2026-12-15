using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Remodul.Notifications.Application.WebPush;
using Remodul.Notifications.Domain;

namespace Remodul.Notifications.Api;

[ApiController]
[Route("api/notifications/web-push")]
public sealed class NotificationsWebPushController : ControllerBase
{
    [HttpGet("public-key")]
    [AllowAnonymous]
    public IResult GetPublicKey([FromServices] GetWebPushPublicKey getWebPushPublicKey)
    {
        var publicKey = getWebPushPublicKey.Handle();
        if (string.IsNullOrWhiteSpace(publicKey))
        {
            return Results.Json(new { code = "PUSH_NOT_CONFIGURED" }, statusCode: StatusCodes.Status503ServiceUnavailable);
        }

        return Results.Ok(new { publicKey });
    }

    [HttpPut("subscriptions/{installationId}")]
    [Authorize]
    [EnableRateLimiting("web-push-subscription-write")]
    public async Task<IResult> UpsertSubscription(
        string installationId,
        UpsertWebPushSubscriptionRequest request,
        [FromServices] UpsertWebPushSubscription upsertWebPushSubscription,
        CancellationToken ct)
    {
        if (!TryGetAccountId(out var accountId))
        {
            return Results.Unauthorized();
        }

        if (string.IsNullOrWhiteSpace(installationId)
            || string.IsNullOrWhiteSpace(request.Endpoint)
            || request.Keys is null
            || string.IsNullOrWhiteSpace(request.Keys.P256Dh)
            || string.IsNullOrWhiteSpace(request.Keys.Auth)
            || request.Channels is null)
        {
            return Results.BadRequest(new { code = "VALIDATION_REQUIRED_FIELD" });
        }

        var rawChannels = request.Channels
            .Where(x => !string.IsNullOrWhiteSpace(x))
            .Select(x => x.Trim())
            .ToList();

        if (rawChannels.Count == 0)
        {
            return Results.BadRequest(new { code = "VALIDATION_REQUIRED_FIELD" });
        }

        var channels = rawChannels
            .Select(MapChannel)
            .ToList();

        if (channels.Any(x => x is null))
        {
            return Results.BadRequest(new { code = "NOTIFICATIONS_CHANNEL_NOT_ALLOWED" });
        }

        var result = await upsertWebPushSubscription.Handle(
            new WebPushSubscriptionPayload(
                installationId.Trim(),
                request.Endpoint.Trim(),
                request.Keys.P256Dh.Trim(),
                request.Keys.Auth.Trim(),
                request.ExpirationTime,
                channels.OfType<NotificationChannel>().ToList(),
                accountId),
            ct);
        if (!result.IsSuccess)
        {
            return Results.BadRequest(new { code = result.ErrorCode });
        }

        return Results.NoContent();
    }

    [HttpDelete("subscriptions/{installationId}")]
    [Authorize]
    [EnableRateLimiting("web-push-subscription-write")]
    public async Task<IResult> DeleteSubscription(
        string installationId,
        [FromServices] DeleteWebPushSubscription deleteWebPushSubscription,
        CancellationToken ct)
    {
        if (!TryGetAccountId(out var accountId))
        {
            return Results.Unauthorized();
        }

        await deleteWebPushSubscription.Handle(installationId, accountId, ct);
        return Results.NoContent();
    }

    [HttpPost("subscriptions/{installationId}/claim")]
    [Authorize]
    public async Task<IResult> ClaimSubscription(
        string installationId,
        [FromServices] ClaimWebPushSubscription claimWebPushSubscription,
        CancellationToken ct)
    {
        if (!TryGetAccountId(out var accountId))
        {
            return Results.Unauthorized();
        }

        var claimed = await claimWebPushSubscription.Handle(installationId, accountId, ct);
        return claimed ? Results.NoContent() : Results.NotFound(new { code = "NOTIFICATIONS_SUBSCRIPTION_NOT_FOUND" });
    }

    private bool TryGetAccountId(out Guid accountId)
    {
        var rawAccountId = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub");
        return Guid.TryParse(rawAccountId, out accountId);
    }

    private static NotificationChannel? MapChannel(string rawChannel)
        => NotificationChannelNames.TryParse(rawChannel);
}

public sealed record UpsertWebPushSubscriptionRequest(
    string Endpoint,
    DateTimeOffset? ExpirationTime,
    WebPushKeysRequest Keys,
    IReadOnlyList<string> Channels);

public sealed record WebPushKeysRequest(string P256Dh, string Auth);
