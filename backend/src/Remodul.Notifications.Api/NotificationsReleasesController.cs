using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Remodul.Notifications.Application.Releases;

namespace Remodul.Notifications.Api;

[ApiController]
[Authorize(Policy = "AdminOnly")]
[Route("api/notifications/releases")]
public sealed class NotificationsReleasesController : ControllerBase
{
    [HttpPost]
    public async Task<IResult> PublishRelease(
        PublishReleaseNotificationRequest request,
        [FromServices] PublishReleaseNotification publishReleaseNotification,
        CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(request.ReleaseId)
            || string.IsNullOrWhiteSpace(request.GitSha)
            || string.IsNullOrWhiteSpace(request.Title)
            || string.IsNullOrWhiteSpace(request.Body)
            || string.IsNullOrWhiteSpace(request.Url))
        {
            return Results.BadRequest(new { code = "VALIDATION_REQUIRED_FIELD" });
        }

        var actorId = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub");
        Guid? publishedByAccountId = Guid.TryParse(actorId, out var parsedActorId) ? parsedActorId : null;

        var result = await publishReleaseNotification.Handle(
            new PublishReleaseNotificationCommand(
                request.ReleaseId.Trim(),
                request.GitSha.Trim(),
                request.BuiltAtUtc,
                request.Title.Trim(),
                request.Body.Trim(),
                request.Url.Trim(),
                publishedByAccountId),
            ct);

        return result.Created
            ? Results.Accepted($"/api/notifications/releases/{request.ReleaseId}", ToPayload(result.State))
            : Results.Ok(ToPayload(result.State));
    }

    [HttpGet("{releaseId}")]
    public async Task<IResult> GetReleaseStatus(
        string releaseId,
        [FromServices] GetReleaseNotificationStatus getReleaseNotificationStatus,
        CancellationToken ct)
    {
        var state = await getReleaseNotificationStatus.Handle(releaseId, ct);
        return state is null
            ? Results.NotFound(new { code = "RELEASE_NOT_FOUND" })
            : Results.Ok(ToPayload(state));
    }

    [HttpPost("{releaseId}/dispatch")]
    public async Task<IResult> DispatchRelease(
        string releaseId,
        [FromServices] DispatchReleaseNotification dispatchReleaseNotification,
        CancellationToken ct)
    {
        var result = await dispatchReleaseNotification.Handle(releaseId, ct);
        if (result.NotFound)
        {
            return Results.NotFound(new { code = "RELEASE_NOT_FOUND" });
        }

        if (result.InProgress && result.State is not null)
        {
            return Results.Conflict(new
            {
                code = "RELEASE_DISPATCH_IN_PROGRESS",
                release = ToPayload(result.State),
            });
        }

        return Results.Ok(ToPayload(result.State!));
    }

    private static object ToPayload(ReleaseDispatchState state) => new
    {
        releaseId = state.ReleaseId,
        status = state.Status.ToString(),
        attemptCount = state.AttemptCount,
        sentCount = state.SentCount,
        goneCount = state.GoneCount,
        failedCount = state.FailedCount,
        lastAttemptAtUtc = state.LastAttemptAtUtc,
        lastError = state.LastError,
    };
}

public sealed record PublishReleaseNotificationRequest(
    string ReleaseId,
    string GitSha,
    DateTimeOffset BuiltAtUtc,
    string Title,
    string Body,
    string Url);
