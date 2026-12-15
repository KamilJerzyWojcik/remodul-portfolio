using Remodul.Iam.Application.TestSupport;

namespace Remodul.Api.TestSupport;

internal static class TestSeedAccountResolver
{
    private const string ClientRole = "Client";

    public static TestSeedFailure? ValidateClientSeedOwner(
        string login,
        IReadOnlyDictionary<string, IamTestAccountLookup> accountsByLogin,
        string missingCode,
        string unknownCode)
    {
        if (!TryGetAccount(login, accountsByLogin, missingCode, unknownCode, out var account, out var failure))
            return failure;

        return string.Equals(account.Role, ClientRole, StringComparison.Ordinal)
            ? null
            : new TestSeedFailure("INVALID_ORDERS_V2_CLIENT_ROLE");
    }

    public static bool TryGetAccount(
        string? login,
        IReadOnlyDictionary<string, IamTestAccountLookup> accountsByLogin,
        string missingCode,
        string unknownCode,
        out IamTestAccountLookup account,
        out TestSeedFailure failure)
    {
        account = default!;
        failure = default!;

        if (string.IsNullOrWhiteSpace(login))
        {
            failure = new TestSeedFailure(missingCode);
            return false;
        }

        if (accountsByLogin.TryGetValue(login, out var found))
        {
            account = found;
            return true;
        }

        failure = new TestSeedFailure(unknownCode);
        return false;
    }

    public static string NormalizeEmail(string email)
        => email.Trim().ToLowerInvariant();
}
