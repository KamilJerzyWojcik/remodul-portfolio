using Remodul.Iam.Application.Admin;
using Remodul.Iam.Application.Ports;
using Remodul.Iam.Domain;

namespace Remodul.Iam.UnitTests;

public sealed class ProvisionOrdersAccountTests
{
    [Fact]
    public async Task Returns_login_already_exists_when_login_is_taken()
    {
        var accounts = new InMemoryAccountRepository();
        accounts.Seed(new Account(
            id: Guid.NewGuid(),
            companyName: "Existing",
            login: "taken@example.com",
            role: AccountRole.Client,
            status: AccountStatus.Active,
            passwordHash: "hash"));

        var useCase = new ProvisionOrdersAccount(accounts, new FakePasswordHasher(), new FakePasswordGenerator("pw"));

        var result = await useCase.Provision(
            new ProvisionOrdersAccountCommand(
                Role: OrdersProvisioningAccountRole.Client,
                CompanyName: "Nowa Firma",
                Login: "taken@example.com",
                Password: null),
            CancellationToken.None);

        Assert.IsType<ProvisionOrdersAccountResult.LoginAlreadyExists>(result);
    }

    [Theory]
    [InlineData("", "login@example.com")]
    [InlineData(" ", "login@example.com")]
    [InlineData("Firma", "")]
    [InlineData("Firma", " ")]
    public async Task Returns_invalid_request_when_company_or_login_is_empty(string companyName, string login)
    {
        var accounts = new InMemoryAccountRepository();
        var useCase = new ProvisionOrdersAccount(accounts, new FakePasswordHasher(), new FakePasswordGenerator("pw"));

        var result = await useCase.Provision(
            new ProvisionOrdersAccountCommand(
                Role: OrdersProvisioningAccountRole.Client,
                CompanyName: companyName,
                Login: login,
                Password: null),
            CancellationToken.None);

        Assert.IsType<ProvisionOrdersAccountResult.InvalidRequest>(result);
    }

    [Fact]
    public async Task Generates_password_when_missing_and_returns_hash_and_account()
    {
        var accounts = new InMemoryAccountRepository();
        var hasher = new FakePasswordHasher();
        var generator = new FakePasswordGenerator("GEN-PASS");
        var useCase = new ProvisionOrdersAccount(accounts, hasher, generator);

        var result = await useCase.Provision(
            new ProvisionOrdersAccountCommand(
                Role: OrdersProvisioningAccountRole.Contractor,
                CompanyName: "Wykonawca XYZ",
                Login: "contractor@example.com",
                Password: null),
            CancellationToken.None);

        var success = Assert.IsType<ProvisionOrdersAccountResult.Success>(result);
        Assert.Equal("GEN-PASS", success.Account.GeneratedPassword);
        Assert.Equal("HASH:GEN-PASS", success.Account.PasswordHash);

        var created = Assert.Single(accounts.All, x => x.Id == success.Account.AccountId);
        Assert.Equal("Wykonawca XYZ", created.CompanyName);
        Assert.Equal("contractor@example.com", created.Login);
        Assert.Equal(AccountRole.Contractor, created.Role);
        Assert.Equal(AccountStatus.Active, created.Status);
        Assert.Equal(success.Account.PasswordHash, created.PasswordHash);
    }

    [Fact]
    public async Task Uses_provided_password_when_passed_explicitly()
    {
        var accounts = new InMemoryAccountRepository();
        var hasher = new FakePasswordHasher();
        var useCase = new ProvisionOrdersAccount(accounts, hasher, new FakePasswordGenerator("IGNORED"));

        var result = await useCase.Provision(
            new ProvisionOrdersAccountCommand(
                Role: OrdersProvisioningAccountRole.Client,
                CompanyName: "Klient ABC",
                Login: "client@example.com",
                Password: "Provided!123"),
            CancellationToken.None);

        var success = Assert.IsType<ProvisionOrdersAccountResult.Success>(result);
        Assert.Equal("Provided!123", success.Account.GeneratedPassword);
        Assert.Equal("HASH:Provided!123", success.Account.PasswordHash);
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
            if (index < 0)
                throw new InvalidOperationException("Account not found.");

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
