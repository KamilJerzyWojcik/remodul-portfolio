using Remodul.Notifications.Application.Ports;
using Remodul.Notifications.Domain;

namespace Remodul.Notifications.Application.Releases;

public sealed record PublishReleaseNotificationCommand(
    string ReleaseId,
    string GitSha,
    DateTimeOffset BuiltAtUtc,
    string Title,
    string Body,
    string Url,
    Guid? PublishedByAccountId);

public sealed record PublishReleaseNotificationResult(bool Created, ReleaseDispatchState State);

public sealed class PublishReleaseNotification(
    IReleasePublicationRepository releases,
    TimeProvider timeProvider)
{
    private readonly IReleasePublicationRepository _releases = releases;
    private readonly TimeProvider _timeProvider = timeProvider;

    public async Task<PublishReleaseNotificationResult> Handle(
        PublishReleaseNotificationCommand command,
        CancellationToken cancellationToken)
    {
        var now = _timeProvider.GetUtcNow();
        var release = new ReleaseAnnouncement(
            ReleaseId: command.ReleaseId,
            GitSha: command.GitSha,
            BuiltAtUtc: command.BuiltAtUtc,
            Title: command.Title,
            Body: command.Body,
            Url: command.Url,
            PublishedAtUtc: now,
            PublishedByAccountId: command.PublishedByAccountId);

        var existing = await _releases.GetStatus(command.ReleaseId, cancellationToken);
        var state = await _releases.Enqueue(release, cancellationToken);
        return new PublishReleaseNotificationResult(existing is null, state);
    }
}
