using System.Security.Cryptography;
using System.Text;
using Microsoft.EntityFrameworkCore;
using Remodul.Iam.Application.Ports;
using Remodul.Iam.Domain;

namespace Remodul.Iam.Infrastructure;

public sealed class EfBrowserSessionStore(DbContext dbContext) : IBrowserSessionStore
{
    private readonly DbContext _dbContext = dbContext;
    private DbSet<BrowserSessionEntity> Sessions => _dbContext.Set<BrowserSessionEntity>();
    private DbSet<AccountEntity> Accounts => _dbContext.Set<AccountEntity>();

    public async Task Create(BrowserSessionCreateRequest request, CancellationToken cancellationToken)
    {
        Sessions.Add(new BrowserSessionEntity
        {
            Id = Guid.NewGuid(),
            SessionIdHash = HashSecret(request.SessionId),
            CsrfTokenHash = HashSecret(request.CsrfToken),
            AccountId = request.AccountId,
            AuthMethod = request.AuthMethod,
            CreatedAtUtc = request.CreatedAtUtc,
            ExpiresAtUtc = request.ExpiresAtUtc,
            LastSeenAtUtc = request.CreatedAtUtc,
            UserAgent = TrimToMaxLength(request.UserAgent, 500),
            IpAddress = TrimToMaxLength(request.IpAddress, 64),
        });

        await _dbContext.SaveChangesAsync(cancellationToken);
    }

    public async Task<BrowserSessionPrincipal?> GetValidSession(
        string sessionId,
        DateTimeOffset utcNow,
        CancellationToken cancellationToken)
    {
        var sessionIdHash = HashSecret(sessionId);
        var result = await Sessions
            .AsNoTracking()
            .Where(session => session.SessionIdHash == sessionIdHash
                && session.RevokedAtUtc == null
                && session.ExpiresAtUtc > utcNow)
            .Join(
                Accounts.AsNoTracking(),
                session => session.AccountId,
                account => account.Id,
                (session, account) => new { session, account })
            .Where(x => x.account.Status == AccountStatus.Active)
            .Select(x => new BrowserSessionPrincipal(
                x.account.Id,
                x.account.Role,
                x.account.AccountKind,
                x.account.CompanyName,
                x.session.ExpiresAtUtc))
            .SingleOrDefaultAsync(cancellationToken);

        return result;
    }

    public async Task<bool> ValidateCsrfToken(
        string sessionId,
        string csrfToken,
        DateTimeOffset utcNow,
        CancellationToken cancellationToken)
    {
        var sessionIdHash = HashSecret(sessionId);
        var csrfTokenHash = HashSecret(csrfToken);

        return await Sessions
            .AsNoTracking()
            .AnyAsync(session => session.SessionIdHash == sessionIdHash
                && session.CsrfTokenHash == csrfTokenHash
                && session.RevokedAtUtc == null
                && session.ExpiresAtUtc > utcNow,
                cancellationToken);
    }

    public async Task ReplaceCsrfToken(
        string sessionId,
        string csrfToken,
        DateTimeOffset utcNow,
        CancellationToken cancellationToken)
    {
        var sessionIdHash = HashSecret(sessionId);
        var session = await Sessions
            .SingleOrDefaultAsync(x => x.SessionIdHash == sessionIdHash
                && x.RevokedAtUtc == null
                && x.ExpiresAtUtc > utcNow,
                cancellationToken);

        if (session is null)
            return;

        session.CsrfTokenHash = HashSecret(csrfToken);
        session.LastSeenAtUtc = utcNow;

        await _dbContext.SaveChangesAsync(cancellationToken);
    }

    public async Task Revoke(
        string sessionId,
        DateTimeOffset revokedAtUtc,
        CancellationToken cancellationToken)
    {
        var sessionIdHash = HashSecret(sessionId);
        var session = await Sessions
            .SingleOrDefaultAsync(x => x.SessionIdHash == sessionIdHash && x.RevokedAtUtc == null, cancellationToken);

        if (session is null)
            return;

        session.RevokedAtUtc = revokedAtUtc;
        await _dbContext.SaveChangesAsync(cancellationToken);
    }

    public async Task RevokeAllForAccount(
        Guid accountId,
        DateTimeOffset revokedAtUtc,
        CancellationToken cancellationToken)
    {
        await Sessions
            .Where(session => session.AccountId == accountId && session.RevokedAtUtc == null)
            .ExecuteUpdateAsync(
                setters => setters.SetProperty(session => session.RevokedAtUtc, revokedAtUtc),
                cancellationToken);
    }

    private static string HashSecret(string secret)
        => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(secret)));

    private static string? TrimToMaxLength(string? value, int maxLength)
        => string.IsNullOrWhiteSpace(value)
            ? null
            : value.Length <= maxLength ? value : value[..maxLength];
}
