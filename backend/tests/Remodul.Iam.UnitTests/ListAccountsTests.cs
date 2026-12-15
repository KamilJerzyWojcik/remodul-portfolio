using Remodul.Iam.Application.Admin;
using Remodul.Iam.Application.Ports;
using Remodul.Iam.Domain;

namespace Remodul.Iam.UnitTests;

public sealed class ListAccountsTests
{
    [Fact]
    public async Task Excludes_admin_accounts()
    {
        var accounts = new InMemoryAccountRepository();
        accounts.Seed(new Account(
            id: Guid.NewGuid(),
            companyName: "Admin",
            login: "admin",
            role: AccountRole.Admin,
            status: AccountStatus.Active,
            passwordHash: "hash"));
        accounts.Seed(new Account(
            id: Guid.NewGuid(),
            companyName: "Client ABC",
            login: "client",
            role: AccountRole.Client,
            status: AccountStatus.Active,
            passwordHash: "hash"));

        var useCase = new ListAccounts(accounts);

        var result = await useCase.Handle(CancellationToken.None);

        Assert.Single(result);
        Assert.Equal(AccountRole.Client, result[0].Role);
    }

    private sealed class InMemoryAccountRepository : IAccountRepository
    {
        private readonly List<Account> _accounts = [];

        public void Seed(Account account) => _accounts.Add(account);

        public Task<Account?> GetByLogin(string login, CancellationToken cancellationToken)
            => Task.FromResult(_accounts.SingleOrDefault(x => x.Login == login));

        public Task<Account?> GetById(Guid accountId, CancellationToken cancellationToken)
            => Task.FromResult(_accounts.SingleOrDefault(x => x.Id == accountId));

        public Task<bool> AnyByLogin(string login, CancellationToken cancellationToken)
            => Task.FromResult(_accounts.Any(x => x.Login == login));

        public Task<bool> AnyByRole(AccountRole role, CancellationToken cancellationToken)
            => Task.FromResult(_accounts.Any(x => x.Role == role));

        public Task<IReadOnlyList<Account>> ListAll(CancellationToken cancellationToken)
            => Task.FromResult<IReadOnlyList<Account>>(_accounts.ToList());

        public Task Add(Account account, CancellationToken cancellationToken)
        {
            _accounts.Add(account);
            return Task.CompletedTask;
        }

        public Task Update(Account account, CancellationToken cancellationToken)
        {
            var index = _accounts.FindIndex(x => x.Id == account.Id);
            if (index < 0) throw new InvalidOperationException("Account not found.");
            _accounts[index] = account;
            return Task.CompletedTask;
        }
    }
}

