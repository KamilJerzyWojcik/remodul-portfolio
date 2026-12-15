using Remodul.Iam.Application.Ports;
using Remodul.Iam.Domain;

namespace Remodul.Iam.Application.Auth;

public sealed record LoginCommand(string Login, string Password);

public abstract record LoginResult
{
    private LoginResult() { }

    public sealed record Success(LoginResponse Response) : LoginResult;
    public sealed record InvalidCredentials : LoginResult;
    public sealed record AccountDeactivated : LoginResult;
}

public sealed record LoginResponse(AccountRole Role, AccountKind AccountKind, Guid AccountId, string CompanyName);

public sealed class Login(IAccountRepository accounts, IPasswordHasher passwordHasher)
{
    private readonly IAccountRepository _accounts = accounts;
    private readonly IPasswordHasher _passwordHasher = passwordHasher;

    public async Task<LoginResult> Handle(LoginCommand command, CancellationToken cancellationToken)
    {
        var account = await _accounts.GetByLogin(command.Login, cancellationToken);
        if (account is null)
            return new LoginResult.InvalidCredentials();

        var passwordValid = _passwordHasher.VerifyHashedPassword(account.PasswordHash, command.Password);
        if (!passwordValid)
            return new LoginResult.InvalidCredentials();

        if (!account.CanLogin())
            return new LoginResult.InvalidCredentials();

        return new LoginResult.Success(new LoginResponse(account.Role, account.AccountKind, account.Id, account.CompanyName));
    }
}
