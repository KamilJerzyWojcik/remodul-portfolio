using Remodul.Iam.Application.Ports;
using Remodul.Iam.Application.Seed;
using Remodul.Iam.Domain;

namespace Remodul.Iam.UnitTests;

public sealed class SeedAdminTests
{
    [Fact]
    public async Task When_admin_exists_seed_is_idempotent()
    {
        var accounts = new InMemoryAccountRepository([
            new Account(
                id: Guid.NewGuid(),
                companyName: "Admin",
                login: "admin",
                role: AccountRole.Admin,
                status: AccountStatus.Active,
                passwordHash: "hash"),
        ]);

        var passwordHasher = new FakePasswordHasher();
        var useCase = new SeedAdmin(accounts, passwordHasher);

        await useCase.Handle(new SeedAdminCommand("Admin", "admin", "admin"), CancellationToken.None);

        Assert.Single(accounts.All);
    }

    [Fact]
    public async Task When_admin_does_not_exist_seed_creates_one()
    {
        var accounts = new InMemoryAccountRepository([]);
        var passwordHasher = new FakePasswordHasher();
        var useCase = new SeedAdmin(accounts, passwordHasher);

        await useCase.Handle(new SeedAdminCommand("Admin", "admin", "admin"), CancellationToken.None);

        var created = Assert.Single(accounts.All);
        Assert.Equal(AccountRole.Admin, created.Role);
        Assert.Equal(AccountStatus.Active, created.Status);
        Assert.Equal("Admin", created.CompanyName);
        Assert.Equal("admin", created.Login);
        Assert.Equal(passwordHasher.HashPassword("admin"), created.PasswordHash);
    }

    private sealed class InMemoryAccountRepository(IReadOnlyList<Account> accounts) : IAccountRepository
    {
        private readonly List<Account> _accounts = accounts.ToList();

        public IReadOnlyList<Account> All => _accounts;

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
            if (index >= 0) _accounts[index] = account;
            return Task.CompletedTask;
        }
    }

    private sealed class FakePasswordHasher : IPasswordHasher
    {
        public string HashPassword(string password) => $"HASH:{password}";

        public bool VerifyHashedPassword(string passwordHash, string providedPassword)
            => passwordHash == HashPassword(providedPassword);
    }
}
