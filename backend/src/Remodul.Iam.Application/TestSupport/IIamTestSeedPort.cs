namespace Remodul.Iam.Application.TestSupport;

public interface IIamTestSeedPort
{
    Task SeedAdmin(
        string adminCompanyName,
        string adminLogin,
        string adminPassword,
        CancellationToken cancellationToken);

    Task<IamTestSeedResult> Seed(IamTestSeedRequest request, CancellationToken cancellationToken);
}

public sealed record IamTestSeedRequest(
    IReadOnlyList<IamTestAccountSeed> Accounts,
    IReadOnlyList<string> OrdersActorProfileLogins,
    IReadOnlyList<IamTestOrdersActorAccountSeed> OrdersActorAccounts);

public sealed record IamTestAccountSeed(
    string CompanyName,
    string Login,
    string Password,
    string Role,
    string Status);

public sealed record IamTestOrdersActorAccountSeed(
    string? Id,
    string FirstName,
    string LastName,
    string Email,
    string Password,
    bool IsActive,
    IamTestOrdersActorAccountKind Kind);

public enum IamTestOrdersActorAccountKind
{
    Partner = 1,
    Warehouseman = 2,
}

public sealed record IamTestSeedResult(
    IamTestSeedFailure? Failure,
    IReadOnlyDictionary<string, IamTestAccountLookup> AccountsByLogin);

public sealed record IamTestAccountLookup(Guid AccountId, string Role);

public sealed record IamTestSeedFailure(string Code, string? Field = null, string? Message = null);
