using Remodul.Iam.Application.Ports;
using Remodul.Iam.Domain;

namespace Remodul.Iam.Application.Admin;

public sealed record DeactivateAccountCommand(Guid AccountId);

public abstract record DeactivateAccountResult
{
    private DeactivateAccountResult() { }

    public sealed record Success : DeactivateAccountResult;
    public sealed record AccountNotFound : DeactivateAccountResult;
    public sealed record CannotDeactivateAdmin : DeactivateAccountResult;
}

public sealed class DeactivateAccount(
    IAccountRepository accounts,
    IBrowserSessionStore browserSessions,
    TimeProvider timeProvider)
{
    private readonly IAccountRepository _accounts = accounts;
    private readonly IBrowserSessionStore _browserSessions = browserSessions;
    private readonly TimeProvider _timeProvider = timeProvider;

    public async Task<DeactivateAccountResult> Handle(DeactivateAccountCommand command, CancellationToken cancellationToken)
    {
        var account = await _accounts.GetById(command.AccountId, cancellationToken);
        if (account is null)
            return new DeactivateAccountResult.AccountNotFound();

        if (account.Role is AccountRole.Admin)
            return new DeactivateAccountResult.CannotDeactivateAdmin();

        account.Deactivate();
        await _accounts.Update(account, cancellationToken);
        await _browserSessions.RevokeAllForAccount(account.Id, _timeProvider.GetUtcNow(), cancellationToken);

        return new DeactivateAccountResult.Success();
    }
}
