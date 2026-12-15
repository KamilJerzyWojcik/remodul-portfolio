using System.Security.Cryptography;
using Remodul.Iam.Application.Ports;
using Remodul.Iam.Domain;

namespace Remodul.Iam.Application.Auth;

public sealed record CreateBrowserSessionCommand(
    Guid AccountId,
    AccountRole Role,
    AccountKind AccountKind,
    string CompanyName,
    string AuthMethod,
    string? UserAgent,
    string? IpAddress);

public sealed record CreatedBrowserSession(string SessionId, string CsrfToken, DateTimeOffset ExpiresAtUtc);

public sealed record RefreshBrowserSessionCsrfCommand(string SessionId);

public sealed class CreateBrowserSession(IBrowserSessionStore sessions, TimeProvider timeProvider)
{
    private static readonly TimeSpan SessionLifetime = TimeSpan.FromDays(14);
    private readonly IBrowserSessionStore _sessions = sessions;
    private readonly TimeProvider _timeProvider = timeProvider;

    public async Task<CreatedBrowserSession> Handle(CreateBrowserSessionCommand command, CancellationToken cancellationToken)
    {
        var now = _timeProvider.GetUtcNow();
        var sessionId = GenerateSecret();
        var csrfToken = GenerateSecret();
        var expiresAtUtc = now.Add(SessionLifetime);

        await _sessions.Create(
            new BrowserSessionCreateRequest(
                sessionId,
                csrfToken,
                command.AccountId,
                command.AuthMethod,
                now,
                expiresAtUtc,
                command.UserAgent,
                command.IpAddress),
            cancellationToken);

        return new CreatedBrowserSession(sessionId, csrfToken, expiresAtUtc);
    }

    private static string GenerateSecret()
    {
        Span<byte> bytes = stackalloc byte[32];
        RandomNumberGenerator.Fill(bytes);
        return Convert.ToBase64String(bytes)
            .TrimEnd('=')
            .Replace('+', '-')
            .Replace('/', '_');
    }
}

public sealed class RefreshBrowserSessionCsrf(IBrowserSessionStore sessions, TimeProvider timeProvider)
{
    private readonly IBrowserSessionStore _sessions = sessions;
    private readonly TimeProvider _timeProvider = timeProvider;

    public async Task<CreatedBrowserSession?> Handle(RefreshBrowserSessionCsrfCommand command, CancellationToken cancellationToken)
    {
        var now = _timeProvider.GetUtcNow();
        var session = await _sessions.GetValidSession(command.SessionId, now, cancellationToken);
        if (session is null)
            return null;

        var csrfToken = CreateBrowserSessionSecret.Generate();
        await _sessions.ReplaceCsrfToken(command.SessionId, csrfToken, now, cancellationToken);

        return new CreatedBrowserSession(command.SessionId, csrfToken, session.ExpiresAtUtc);
    }
}

public sealed class RevokeBrowserSession(IBrowserSessionStore sessions, TimeProvider timeProvider)
{
    private readonly IBrowserSessionStore _sessions = sessions;
    private readonly TimeProvider _timeProvider = timeProvider;

    public Task Handle(string sessionId, CancellationToken cancellationToken)
        => _sessions.Revoke(sessionId, _timeProvider.GetUtcNow(), cancellationToken);
}

internal static class CreateBrowserSessionSecret
{
    public static string Generate()
    {
        Span<byte> bytes = stackalloc byte[32];
        RandomNumberGenerator.Fill(bytes);
        return Convert.ToBase64String(bytes)
            .TrimEnd('=')
            .Replace('+', '-')
            .Replace('/', '_');
    }
}
