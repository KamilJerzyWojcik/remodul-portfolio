using Remodul.Iam.Application.Admin;
using Remodul.Iam.Application.Ports;
using Remodul.Iam.Domain;

namespace Remodul.Iam.UnitTests;

public sealed class CreateAccountTests
{
    [Fact]
    public async Task Returns_login_already_exists_when_login_is_taken()
    {
        var accounts = new InMemoryAccountRepository();
        accounts.Seed(new Account(
            id: Guid.NewGuid(),
            companyName: "Existing",
            login: "taken",
            role: AccountRole.Client,
            status: AccountStatus.Active,
            passwordHash: "hash"));

        var useCase = new CreateAccount(accounts, new FakePasswordHasher(), new FakePasswordGenerator("pw"));

        var result = await useCase.Handle(new CreateAccountCommand(AccountRole.Client, "Client ABC", "taken"), CancellationToken.None);

        Assert.IsType<CreateAccountResult.LoginAlreadyExists>(result);
    }

    [Theory]
    [InlineData("", "login")]
    [InlineData(" ", "login")]
    [InlineData("Company", "")]
    [InlineData("Company", " ")]
    public async Task Returns_invalid_request_when_company_or_login_is_empty(string companyName, string login)
    {
        var accounts = new InMemoryAccountRepository();
        var useCase = new CreateAccount(accounts, new FakePasswordHasher(), new FakePasswordGenerator("pw"));

        var result = await useCase.Handle(new CreateAccountCommand(AccountRole.Client, companyName, login), CancellationToken.None);

        Assert.IsType<CreateAccountResult.InvalidRequest>(result);
    }

    [Fact]
    public async Task Returns_unsupported_role_when_role_is_admin()
    {
        var accounts = new InMemoryAccountRepository();
        var useCase = new CreateAccount(accounts, new FakePasswordHasher(), new FakePasswordGenerator("pw"));

        var result = await useCase.Handle(new CreateAccountCommand(AccountRole.Admin, "Admin", "admin2"), CancellationToken.None);

        Assert.IsType<CreateAccountResult.UnsupportedRole>(result);
    }

    [Fact]
    public async Task Creates_active_account_and_returns_generated_password()
    {
        var accounts = new InMemoryAccountRepository();
        var passwordHasher = new FakePasswordHasher();
        var passwordGenerator = new FakePasswordGenerator("pw123");
        var useCase = new CreateAccount(accounts, passwordHasher, passwordGenerator);

        var result = await useCase.Handle(new CreateAccountCommand(AccountRole.Contractor, "Wykonawca XYZ", "wyk_xyz"), CancellationToken.None);

        var success = Assert.IsType<CreateAccountResult.Success>(result);
        Assert.Equal("pw123", success.Response.GeneratedPassword);
        Assert.NotEqual(Guid.Empty, success.Response.AccountId);

        var created = Assert.Single(accounts.All, x => x.Id == success.Response.AccountId);
        Assert.Equal("Wykonawca XYZ", created.CompanyName);
        Assert.Equal("wyk_xyz", created.Login);
        Assert.Equal(AccountRole.Contractor, created.Role);
        Assert.Equal(AccountStatus.Active, created.Status);
        Assert.Equal(passwordHasher.HashPassword("pw123"), created.PasswordHash);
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
}
