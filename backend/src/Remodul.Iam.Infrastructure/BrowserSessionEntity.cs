namespace Remodul.Iam.Infrastructure;

public sealed class BrowserSessionEntity
{
    public Guid Id { get; set; }
    public required string SessionIdHash { get; set; }
    public Guid AccountId { get; set; }
    public required string CsrfTokenHash { get; set; }
    public required string AuthMethod { get; set; }
    public DateTimeOffset CreatedAtUtc { get; set; }
    public DateTimeOffset ExpiresAtUtc { get; set; }
    public DateTimeOffset? RevokedAtUtc { get; set; }
    public string? UserAgent { get; set; }
    public string? IpAddress { get; set; }
    public DateTimeOffset LastSeenAtUtc { get; set; }
}
