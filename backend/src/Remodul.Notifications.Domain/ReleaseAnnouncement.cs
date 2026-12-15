namespace Remodul.Notifications.Domain;

public sealed record ReleaseAnnouncement(
    string ReleaseId,
    string GitSha,
    DateTimeOffset BuiltAtUtc,
    string Title,
    string Body,
    string Url,
    DateTimeOffset PublishedAtUtc,
    Guid? PublishedByAccountId);
