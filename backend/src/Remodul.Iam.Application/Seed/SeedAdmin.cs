using Remodul.Iam.Application.Ports;
using Remodul.Iam.Domain;

namespace Remodul.Iam.Application.Seed;

public sealed record SeedAdminCommand(string CompanyName, string Login, string Password);

public sealed class SeedAdmin(IAccountRepository accounts, IPasswordHasher passwordHasher)
{
    private readonly IAccountRepository _accounts = accounts;
    private readonly IPasswordHasher _passwordHasher = passwordHasher;

    public async Task Handle(SeedAdminCommand command, CancellationToken cancellationToken)
    {
        var adminExists = await _accounts.AnyByRole(AccountRole.Admin, cancellationToken);
        if (adminExists)
            return;

        var passwordHash = _passwordHasher.HashPassword(command.Password);
        var admin = new Account(
            id: Guid.NewGuid(),
            companyName: command.CompanyName,
            login: command.Login,
            role: AccountRole.Admin,
            accountKind: AccountKind.Admin,
            status: AccountStatus.Active,
            passwordHash: passwordHash);

        await _accounts.Add(admin, cancellationToken);
    }
}
