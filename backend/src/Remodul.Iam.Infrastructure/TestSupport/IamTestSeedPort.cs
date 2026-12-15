using Microsoft.EntityFrameworkCore;
using Remodul.Iam.Application.Ports;
using Remodul.Iam.Application.Seed;
using Remodul.Iam.Application.TestSupport;
using Remodul.Iam.Domain;

namespace Remodul.Iam.Infrastructure.TestSupport;

public sealed class IamTestSeedPort(
    DbContext dbContext,
    SeedAdmin seedAdmin,
    IPasswordHasher passwordHasher) : IIamTestSeedPort
{
    private DbSet<AccountEntity> Accounts => dbContext.Set<AccountEntity>();

    public Task SeedAdmin(
        string adminCompanyName,
        string adminLogin,
        string adminPassword,
        CancellationToken cancellationToken)
        => seedAdmin.Handle(
            new SeedAdminCommand(adminCompanyName, adminLogin, adminPassword),
            cancellationToken);

    public async Task<IamTestSeedResult> Seed(
        IamTestSeedRequest request,
        CancellationToken cancellationToken)
    {
        foreach (var account in request.Accounts)
        {
            if (!Enum.TryParse<AccountRole>(account.Role, ignoreCase: true, out var role))
                return Failure("INVALID_ROLE");

            if (!Enum.TryParse<AccountStatus>(account.Status, ignoreCase: true, out var status))
                return Failure("INVALID_STATUS");

            Accounts.Add(new AccountEntity
            {
                Id = Guid.NewGuid(),
                CompanyName = account.CompanyName,
                Login = account.Login,
                PasswordHash = passwordHasher.HashPassword(account.Password),
                Role = role,
                AccountKind = role == AccountRole.Admin ? AccountKind.Admin : AccountKind.TenantOwner,
                Status = status,
            });
        }

        if (request.Accounts.Count > 0)
            await dbContext.SaveChangesAsync(cancellationToken);

        var accountsByLogin = await LoadAccounts(cancellationToken);

        foreach (var login in request.OrdersActorProfileLogins)
        {
            if (!accountsByLogin.TryGetValue(login, out var account))
                return Failure("UNKNOWN_ORDERS_V2_LOGIN");

            var entity = await Accounts.SingleAsync(x => x.Id == account.AccountId, cancellationToken);
            entity.AccountKind = AccountKind.OrdersActor;
        }

        foreach (var actorAccount in request.OrdersActorAccounts)
        {
            var seeded = await SeedOrdersActorAccount(actorAccount, cancellationToken);
            if (seeded.Failure is not null)
                return seeded;
        }

        if (request.OrdersActorProfileLogins.Count > 0 || request.OrdersActorAccounts.Count > 0)
            await dbContext.SaveChangesAsync(cancellationToken);

        return new IamTestSeedResult(null, await LoadAccounts(cancellationToken));
    }

    private async Task<IamTestSeedResult> SeedOrdersActorAccount(
        IamTestOrdersActorAccountSeed seed,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(seed.Email))
            return Failure(MissingEmailCode(seed.Kind));

        Guid accountId;
        if (string.IsNullOrWhiteSpace(seed.Id))
        {
            accountId = Guid.NewGuid();
        }
        else if (!Guid.TryParse(seed.Id, out accountId))
        {
            return Failure(InvalidIdCode(seed.Kind));
        }

        var normalizedEmail = NormalizeLogin(seed.Email);
        var account = await Accounts.SingleOrDefaultAsync(
            x => x.Login.ToLower() == normalizedEmail,
            cancellationToken);

        if (account is null)
        {
            Accounts.Add(new AccountEntity
            {
                Id = accountId,
                CompanyName = $"{seed.FirstName} {seed.LastName}",
                Login = normalizedEmail,
                PasswordHash = passwordHasher.HashPassword(seed.Password),
                Role = AccountRole.Client,
                AccountKind = AccountKind.OrdersActor,
                Status = seed.IsActive ? AccountStatus.Active : AccountStatus.Deactivated,
            });

            return new IamTestSeedResult(null, new Dictionary<string, IamTestAccountLookup>());
        }

        if (!string.IsNullOrWhiteSpace(seed.Id) && account.Id != accountId)
            return Failure(LoginIdConflictCode(seed.Kind));

        account.CompanyName = $"{seed.FirstName} {seed.LastName}";
        account.Login = normalizedEmail;
        account.PasswordHash = passwordHasher.HashPassword(seed.Password);
        account.Role = AccountRole.Client;
        account.AccountKind = AccountKind.OrdersActor;
        account.Status = seed.IsActive ? AccountStatus.Active : AccountStatus.Deactivated;

        return new IamTestSeedResult(null, new Dictionary<string, IamTestAccountLookup>());
    }

    private async Task<IReadOnlyDictionary<string, IamTestAccountLookup>> LoadAccounts(CancellationToken cancellationToken)
        => await Accounts
            .AsNoTracking()
            .ToDictionaryAsync(
                x => x.Login,
                x => new IamTestAccountLookup(x.Id, x.Role.ToString()),
                StringComparer.OrdinalIgnoreCase,
                cancellationToken);

    private static IamTestSeedResult Failure(string code)
        => new(new IamTestSeedFailure(code), new Dictionary<string, IamTestAccountLookup>());

    private static string NormalizeLogin(string value)
        => value.Trim().ToLowerInvariant();

    private static string MissingEmailCode(IamTestOrdersActorAccountKind kind)
        => kind switch
        {
            IamTestOrdersActorAccountKind.Partner => "MISSING_ORDERS_V2_PARTNER_EMAIL",
            IamTestOrdersActorAccountKind.Warehouseman => "MISSING_ORDERS_V2_WAREHOUSEMAN_EMAIL",
            _ => "MISSING_ORDERS_V2_EMAIL",
        };

    private static string InvalidIdCode(IamTestOrdersActorAccountKind kind)
        => kind switch
        {
            IamTestOrdersActorAccountKind.Partner => "INVALID_ORDERS_V2_PARTNER_ID",
            IamTestOrdersActorAccountKind.Warehouseman => "INVALID_ORDERS_V2_WAREHOUSEMAN_ID",
            _ => "INVALID_ORDERS_V2_ACTOR_ID",
        };

    private static string LoginIdConflictCode(IamTestOrdersActorAccountKind kind)
        => kind switch
        {
            IamTestOrdersActorAccountKind.Partner => "ORDERS_V2_PARTNER_LOGIN_ID_CONFLICT",
            IamTestOrdersActorAccountKind.Warehouseman => "ORDERS_V2_WAREHOUSEMAN_LOGIN_ID_CONFLICT",
            _ => "ORDERS_V2_ACTOR_LOGIN_ID_CONFLICT",
        };
}
