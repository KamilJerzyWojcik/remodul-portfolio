using Remodul.Iam.Application.Ports;
using Remodul.Iam.Domain;

namespace Remodul.Iam.Application.Admin;

public sealed record ResetPasswordCommand(Guid AccountId);

public abstract record ResetPasswordResult
{
    private ResetPasswordResult() { }

    public sealed record Success(ResetPasswordResponse Response) : ResetPasswordResult;
    public sealed record AccountNotFound : ResetPasswordResult;
    public sealed record CannotResetAdmin : ResetPasswordResult;
}

public sealed record ResetPasswordResponse(string GeneratedPassword);

public sealed class ResetPassword(
    IAccountRepository accounts,
    IPasswordHasher passwordHasher,
    IPasswordGenerator passwordGenerator,
    IBrowserSessionStore browserSessions,
    TimeProvider timeProvider)
{
    private readonly IAccountRepository _accounts = accounts;
    private readonly IPasswordHasher _passwordHasher = passwordHasher;
    private readonly IPasswordGenerator _passwordGenerator = passwordGenerator;
    private readonly IBrowserSessionStore _browserSessions = browserSessions;
    private readonly TimeProvider _timeProvider = timeProvider;

    public async Task<ResetPasswordResult> Handle(ResetPasswordCommand command, CancellationToken cancellationToken)
    {
        var account = await _accounts.GetById(command.AccountId, cancellationToken);
        if (account is null)
            return new ResetPasswordResult.AccountNotFound();

        if (account.Role is AccountRole.Admin)
            return new ResetPasswordResult.CannotResetAdmin();

        var generatedPassword = _passwordGenerator.Generate();
        var passwordHash = _passwordHasher.HashPassword(generatedPassword);

        account.ResetPassword(passwordHash);
        await _accounts.Update(account, cancellationToken);
        await _browserSessions.RevokeAllForAccount(account.Id, _timeProvider.GetUtcNow(), cancellationToken);

        return new ResetPasswordResult.Success(new ResetPasswordResponse(generatedPassword));
    }
}
