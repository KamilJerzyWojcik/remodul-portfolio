using Remodul.Iam.Application.Ports;
using Remodul.Iam.Domain;

namespace Remodul.Iam.Application.Admin;

public sealed record AccountListItem(Guid AccountId, string CompanyName, string Login, AccountRole Role, AccountStatus Status);

public sealed class ListAccounts(IAccountRepository accounts)
{
    private readonly IAccountRepository _accounts = accounts;

    public async Task<IReadOnlyList<AccountListItem>> Handle(CancellationToken cancellationToken)
    {
        var accounts = await _accounts.ListAll(cancellationToken);

        return accounts
            .Where(x => x.Role is not AccountRole.Admin)
            .Select(x => new AccountListItem(x.Id, x.CompanyName, x.Login, x.Role, x.Status))
            .ToList();
    }
}

