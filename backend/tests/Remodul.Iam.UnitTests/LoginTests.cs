using Remodul.Iam.Application.Auth;
using Remodul.Iam.Application.Ports;
using Remodul.Iam.Domain;

namespace Remodul.Iam.UnitTests;

public sealed class LoginTests
{
    [Fact]
    public async Task Returns_invalid_credentials_when_account_does_not_exist()
    {
        var accounts = new InMemoryAccountRepository([]);
        var passwordHasher = new FakePasswordHasher();

        var useCase = new Login(accounts, passwordHasher);

        var result = await useCase.Handle(new LoginCommand("missing", "pass"), CancellationToken.None);

        Assert.IsType<LoginResult.InvalidCredentials>(result);
    }

    [Fact]
    public async Task Returns_invalid_credentials_when_password_is_invalid()
    {
        var passwordHasher = new FakePasswordHasher();
        var account = new Account(
            id: Guid.NewGuid(),
            companyName: "Client ABC",
            login: "client",
            role: AccountRole.Client,
            status: AccountStatus.Active,
            passwordHash: passwordHasher.HashPassword("correct"));

        var accounts = new InMemoryAccountRepository([account]);

        var useCase = new Login(accounts, passwordHasher);

        var result = await useCase.Handle(new LoginCommand("client", "wrong"), CancellationToken.None);

        Assert.IsType<LoginResult.InvalidCredentials>(result);
    }

    [Fact]
    public async Task Returns_invalid_credentials_when_status_is_deactivated_even_if_password_is_valid()
    {
        var passwordHasher = new FakePasswordHasher();
        var account = new Account(
            id: Guid.NewGuid(),
            companyName: "Client ABC",
            login: "client",
            role: AccountRole.Client,
            status: AccountStatus.Deactivated,
            passwordHash: passwordHasher.HashPassword("pass"));

        var accounts = new InMemoryAccountRepository([account]);

        var useCase = new Login(accounts, passwordHasher);

        var result = await useCase.Handle(new LoginCommand("client", "pass"), CancellationToken.None);

        Assert.IsType<LoginResult.InvalidCredentials>(result);
    }

    [Fact]
    public async Task Returns_success_without_browser_token_when_credentials_are_valid()
    {
        var passwordHasher = new FakePasswordHasher();
        var account = new Account(
            id: Guid.NewGuid(),
            companyName: "Client ABC",
            login: "client",
            role: AccountRole.Client,
            status: AccountStatus.Active,
            passwordHash: passwordHasher.HashPassword("pass"));

        var accounts = new InMemoryAccountRepository([account]);

        var useCase = new Login(accounts, passwordHasher);

        var result = await useCase.Handle(new LoginCommand("client", "pass"), CancellationToken.None);

        var success = Assert.IsType<LoginResult.Success>(result);
        Assert.Equal(AccountRole.Client, success.Response.Role);
        Assert.Equal(account.Id, success.Response.AccountId);
        Assert.Equal(account.CompanyName, success.Response.CompanyName);
    }

    private sealed class InMemoryAccountRepository(IReadOnlyList<Account> accounts) : IAccountRepository
    {
        private readonly List<Account> _accounts = accounts.ToList();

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
