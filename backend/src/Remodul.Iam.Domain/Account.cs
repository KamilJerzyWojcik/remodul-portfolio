namespace Remodul.Iam.Domain;

public sealed class Account
{
    public Account(Guid id, string companyName, string login, AccountRole role, AccountStatus status, string passwordHash)
        : this(id, companyName, login, role, InferAccountKind(role), status, passwordHash)
    {
    }

    public Account(Guid id, string companyName, string login, AccountRole role, AccountKind accountKind, AccountStatus status, string passwordHash)
    {
        if (id == Guid.Empty) throw new ArgumentException("Account id must not be empty.", nameof(id));
        if (string.IsNullOrWhiteSpace(companyName)) throw new ArgumentException("Company name is required.", nameof(companyName));
        if (string.IsNullOrWhiteSpace(login)) throw new ArgumentException("Login is required.", nameof(login));
        if (string.IsNullOrWhiteSpace(passwordHash)) throw new ArgumentException("Password hash is required.", nameof(passwordHash));

        Id = id;
        CompanyName = companyName;
        Login = login;
        Role = role;
        AccountKind = accountKind;
        Status = status;
        PasswordHash = passwordHash;
    }

    public Guid Id { get; }
    public string CompanyName { get; }
    public string Login { get; }
    public AccountRole Role { get; }
    public AccountKind AccountKind { get; }
    public AccountStatus Status { get; private set; }
    public string PasswordHash { get; private set; }

    public bool CanLogin() => Status == AccountStatus.Active;

    public void Deactivate()
    {
        Status = AccountStatus.Deactivated;
    }

    public void ResetPassword(string newPasswordHash)
    {
        if (string.IsNullOrWhiteSpace(newPasswordHash))
            throw new ArgumentException("Password hash is required.", nameof(newPasswordHash));

        PasswordHash = newPasswordHash;
    }

    private static AccountKind InferAccountKind(AccountRole role)
        => role switch
        {
            AccountRole.Admin => AccountKind.Admin,
            AccountRole.Client or AccountRole.Contractor => AccountKind.TenantOwner,
            _ => AccountKind.TenantOwner,
        };
}
