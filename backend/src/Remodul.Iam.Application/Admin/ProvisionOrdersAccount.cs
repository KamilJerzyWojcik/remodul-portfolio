using Remodul.Iam.Application.Ports;
using Remodul.Iam.Domain;

namespace Remodul.Iam.Application.Admin;

public sealed class ProvisionOrdersAccount(
    IAccountRepository accounts,
    IPasswordHasher passwordHasher,
    IPasswordGenerator passwordGenerator) : IOrdersAccountProvisioningPort
{
    private readonly IAccountRepository _accounts = accounts;
    private readonly IPasswordHasher _passwordHasher = passwordHasher;
    private readonly IPasswordGenerator _passwordGenerator = passwordGenerator;

    public async Task<ProvisionOrdersAccountResult> Provision(
        ProvisionOrdersAccountCommand command,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(command.CompanyName) || string.IsNullOrWhiteSpace(command.Login))
            return new ProvisionOrdersAccountResult.InvalidRequest();

        var normalizedLogin = command.Login.Trim();
        if (await _accounts.AnyByLogin(normalizedLogin, cancellationToken))
            return new ProvisionOrdersAccountResult.LoginAlreadyExists();

        var generatedPassword = string.IsNullOrWhiteSpace(command.Password)
            ? _passwordGenerator.Generate()
            : command.Password.Trim();

        var passwordHash = _passwordHasher.HashPassword(generatedPassword);
        var role = command.Role switch
        {
            OrdersProvisioningAccountRole.Client => AccountRole.Client,
            OrdersProvisioningAccountRole.Contractor => AccountRole.Contractor,
            _ => throw new InvalidOperationException($"Unsupported provisioning role '{command.Role}'."),
        };

        var account = new Account(
            id: Guid.NewGuid(),
            companyName: command.CompanyName.Trim(),
            login: normalizedLogin,
            role: role,
            accountKind: AccountKind.OrdersActor,
            status: AccountStatus.Active,
            passwordHash: passwordHash);

        await _accounts.Add(account, cancellationToken);

        return new ProvisionOrdersAccountResult.Success(
            new ProvisionedOrdersAccount(
                AccountId: account.Id,
                Login: account.Login,
                PasswordHash: passwordHash,
                GeneratedPassword: generatedPassword));
    }
}
