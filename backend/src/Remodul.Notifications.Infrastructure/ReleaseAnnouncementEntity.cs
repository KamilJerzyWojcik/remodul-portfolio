namespace Remodul.Notifications.Infrastructure;

public sealed class ReleaseAnnouncementEntity
{
    public required string ReleaseId { get; set; }
    public required string GitSha { get; set; }
    public DateTimeOffset BuiltAtUtc { get; set; }
    public required string Title { get; set; }
    public required string Body { get; set; }
    public required string Url { get; set; }
    public DateTimeOffset PublishedAtUtc { get; set; }
    public Guid? PublishedByAccountId { get; set; }
}
