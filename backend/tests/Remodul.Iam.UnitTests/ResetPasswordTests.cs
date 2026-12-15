using Remodul.Iam.Application.Admin;
using Remodul.Iam.Application.Ports;
using Remodul.Iam.Domain;

namespace Remodul.Iam.UnitTests;

public sealed class ResetPasswordTests
{
    [Fact]
    public async Task Returns_not_found_when_account_does_not_exist()
    {
        var accounts = new InMemoryAccountRepository();
        var useCase = new ResetPassword(accounts, new FakePasswordHasher(), new FakePasswordGenerator("pw"), new FakeBrowserSessionStore(), TimeProvider.System);

        var result = await useCase.Handle(new ResetPasswordCommand(Guid.NewGuid()), CancellationToken.None);

        Assert.IsType<ResetPasswordResult.AccountNotFound>(result);
    }

    [Fact]
    public async Task Returns_cannot_reset_admin_when_account_is_admin()
    {
        var accounts = new InMemoryAccountRepository();
        var accountId = Guid.NewGuid();
        accounts.Seed(new Account(
            id: accountId,
            companyName: "Admin",
            login: "admin",
            role: AccountRole.Admin,
            status: AccountStatus.Active,
            passwordHash: "hash"));

        var useCase = new ResetPassword(accounts, new FakePasswordHasher(), new FakePasswordGenerator("pw"), new FakeBrowserSessionStore(), TimeProvider.System);

        var result = await useCase.Handle(new ResetPasswordCommand(accountId), CancellationToken.None);

        Assert.IsType<ResetPasswordResult.CannotResetAdmin>(result);
    }

    [Fact]
    public async Task Resets_password_and_returns_generated_password()
    {
        var accounts = new InMemoryAccountRepository();
        var passwordHasher = new FakePasswordHasher();
        var accountId = Guid.NewGuid();
        accounts.Seed(new Account(
            id: accountId,
            companyName: "Client ABC",
            login: "client",
            role: AccountRole.Client,
            status: AccountStatus.Active,
            passwordHash: passwordHasher.HashPassword("old")));

        var sessions = new FakeBrowserSessionStore();
        var useCase = new ResetPassword(accounts, passwordHasher, new FakePasswordGenerator("newpass"), sessions, TimeProvider.System);

        var result = await useCase.Handle(new ResetPasswordCommand(accountId), CancellationToken.None);

        var success = Assert.IsType<ResetPasswordResult.Success>(result);
        Assert.Equal("newpass", success.Response.GeneratedPassword);

        var updated = Assert.Single(accounts.All, x => x.Id == accountId);
        Assert.Equal(passwordHasher.HashPassword("newpass"), updated.PasswordHash);
        Assert.Equal(accountId, sessions.RevokedAccountId);
    }

    private sealed class InMemoryAccountRepository : IAccountRepository
    {
        private readonly List<Account> _accounts = [];

        public IReadOnlyList<Account> All => _accounts;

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

    private sealed class FakePasswordHasher : IPasswordHasher
    {
        public string HashPassword(string password) => $"HASH:{password}";

        public bool VerifyHashedPassword(string passwordHash, string providedPassword)
            => passwordHash == HashPassword(providedPassword);
    }

    private sealed class FakePasswordGenerator(string password) : IPasswordGenerator
    {
        private readonly string _password = password;

        public string Generate() => _password;
    }

    private sealed class FakeBrowserSessionStore : IBrowserSessionStore
    {
        public Guid? RevokedAccountId { get; private set; }

        public Task Create(BrowserSessionCreateRequest request, CancellationToken cancellationToken)
            => Task.CompletedTask;

        public Task<BrowserSessionPrincipal?> GetValidSession(string sessionId, DateTimeOffset utcNow, CancellationToken cancellationToken)
            => Task.FromResult<BrowserSessionPrincipal?>(null);

        public Task<bool> ValidateCsrfToken(string sessionId, string csrfToken, DateTimeOffset utcNow, CancellationToken cancellationToken)
            => Task.FromResult(false);

        public Task ReplaceCsrfToken(string sessionId, string csrfToken, DateTimeOffset utcNow, CancellationToken cancellationToken)
            => Task.CompletedTask;

        public Task Revoke(string sessionId, DateTimeOffset revokedAtUtc, CancellationToken cancellationToken)
            => Task.CompletedTask;

        public Task RevokeAllForAccount(Guid accountId, DateTimeOffset revokedAtUtc, CancellationToken cancellationToken)
        {
            RevokedAccountId = accountId;
            return Task.CompletedTask;
        }
    }
}
