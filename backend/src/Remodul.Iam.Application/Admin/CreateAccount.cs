using Remodul.Iam.Application.Ports;
using Remodul.Iam.Domain;

namespace Remodul.Iam.Application.Admin;

public sealed record CreateAccountCommand(AccountRole Role, string CompanyName, string Login);

public abstract record CreateAccountResult
{
    private CreateAccountResult() { }

    public sealed record Success(CreateAccountResponse Response) : CreateAccountResult;
    public sealed record LoginAlreadyExists : CreateAccountResult;
    public sealed record UnsupportedRole : CreateAccountResult;
    public sealed record InvalidRequest : CreateAccountResult;
}

public sealed record CreateAccountResponse(Guid AccountId, string GeneratedPassword);

public sealed class CreateAccount(IAccountRepository accounts, IPasswordHasher passwordHasher, IPasswordGenerator passwordGenerator)
{
    private readonly IAccountRepository _accounts = accounts;
    private readonly IPasswordHasher _passwordHasher = passwordHasher;
    private readonly IPasswordGenerator _passwordGenerator = passwordGenerator;

    public async Task<CreateAccountResult> Handle(CreateAccountCommand command, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(command.CompanyName) || string.IsNullOrWhiteSpace(command.Login))
            return new CreateAccountResult.InvalidRequest();

        if (command.Role is AccountRole.Admin)
            return new CreateAccountResult.UnsupportedRole();

        var loginTaken = await _accounts.AnyByLogin(command.Login, cancellationToken);
        if (loginTaken)
            return new CreateAccountResult.LoginAlreadyExists();

        var generatedPassword = _passwordGenerator.Generate();
        var passwordHash = _passwordHasher.HashPassword(generatedPassword);

        var account = new Account(
            id: Guid.NewGuid(),
            companyName: command.CompanyName,
            login: command.Login,
            role: command.Role,
            accountKind: AccountKind.TenantOwner,
            status: AccountStatus.Active,
            passwordHash: passwordHash);

        await _accounts.Add(account, cancellationToken);

        return new CreateAccountResult.Success(new CreateAccountResponse(account.Id, generatedPassword));
    }
}
