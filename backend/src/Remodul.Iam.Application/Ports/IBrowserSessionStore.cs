using Remodul.Iam.Domain;

namespace Remodul.Iam.Application.Ports;

public interface IBrowserSessionStore
{
    Task Create(BrowserSessionCreateRequest request, CancellationToken cancellationToken);

    Task<BrowserSessionPrincipal?> GetValidSession(
        string sessionId,
        DateTimeOffset utcNow,
        CancellationToken cancellationToken);

    Task<bool> ValidateCsrfToken(
        string sessionId,
        string csrfToken,
        DateTimeOffset utcNow,
        CancellationToken cancellationToken);

    Task ReplaceCsrfToken(
        string sessionId,
        string csrfToken,
        DateTimeOffset utcNow,
        CancellationToken cancellationToken);

    Task Revoke(
        string sessionId,
        DateTimeOffset revokedAtUtc,
        CancellationToken cancellationToken);

    Task RevokeAllForAccount(
        Guid accountId,
        DateTimeOffset revokedAtUtc,
        CancellationToken cancellationToken);
}

public sealed record BrowserSessionCreateRequest(
    string SessionId,
    string CsrfToken,
    Guid AccountId,
    string AuthMethod,
    DateTimeOffset CreatedAtUtc,
    DateTimeOffset ExpiresAtUtc,
    string? UserAgent,
    string? IpAddress);

public sealed record BrowserSessionPrincipal(
    Guid AccountId,
    AccountRole Role,
    AccountKind AccountKind,
    string CompanyName,
    DateTimeOffset ExpiresAtUtc);
