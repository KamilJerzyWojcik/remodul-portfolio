using Remodul.Iam.Application.TestSupport;

namespace Remodul.Api.TestSupport;

internal static class TestSeedIamRequestBuilder
{
    public static IamTestSeedRequest BuildInitialRequest(TestSeedRequest request)
        => new(
            Accounts: (request.Accounts ?? [])
                .Select(x => new IamTestAccountSeed(x.CompanyName, x.Login, x.Password, x.Role, x.Status))
                .ToList(),
            OrdersActorProfileLogins: [],
            OrdersActorAccounts: []);

    public static IamTestSeedRequest BuildOrdersProfileKindRequest(TestSeedRequest request)
        => new(
            Accounts: [],
            OrdersActorProfileLogins: (request.OrdersProfiles ?? [])
                .Select(x => x.Login)
                .ToList(),
            OrdersActorAccounts: []);

    public static TestSeedOrdersActorIamRequestBuild BuildOrdersActorRequest(
        TestSeedRequest request,
        IReadOnlyDictionary<string, IamTestAccountLookup> accountsByLogin)
    {
        var actorAccounts = new List<IamTestOrdersActorAccountSeed>();

        foreach (var partner in request.OrdersPartners ?? [])
        {
            var failure = TestSeedAccountResolver.ValidateClientSeedOwner(
                partner.ClientLogin,
                accountsByLogin,
                "MISSING_ORDERS_V2_CLIENT_LOGIN",
                "UNKNOWN_ORDERS_V2_CLIENT_LOGIN");
            if (failure is not null)
                return TestSeedOrdersActorIamRequestBuild.Failed(failure);

            if (string.IsNullOrWhiteSpace(partner.Email))
                return TestSeedOrdersActorIamRequestBuild.Failed(new TestSeedFailure("MISSING_ORDERS_V2_PARTNER_EMAIL"));

            actorAccounts.Add(new IamTestOrdersActorAccountSeed(
                partner.Id,
                partner.FirstName,
                partner.LastName,
                partner.Email,
                partner.Password,
                partner.IsActive,
                IamTestOrdersActorAccountKind.Partner));
        }

        foreach (var warehouseman in request.OrdersWarehousemen ?? [])
        {
            var failure = TestSeedAccountResolver.ValidateClientSeedOwner(
                warehouseman.ClientLogin,
                accountsByLogin,
                "MISSING_ORDERS_V2_CLIENT_LOGIN",
                "UNKNOWN_ORDERS_V2_CLIENT_LOGIN");
            if (failure is not null)
                return TestSeedOrdersActorIamRequestBuild.Failed(failure);

            if (string.IsNullOrWhiteSpace(warehouseman.Email))
                return TestSeedOrdersActorIamRequestBuild.Failed(new TestSeedFailure("MISSING_ORDERS_V2_WAREHOUSEMAN_EMAIL"));

            actorAccounts.Add(new IamTestOrdersActorAccountSeed(
                warehouseman.Id,
                warehouseman.FirstName,
                warehouseman.LastName,
                warehouseman.Email,
                warehouseman.Password,
                warehouseman.IsActive,
                IamTestOrdersActorAccountKind.Warehouseman));
        }

        return TestSeedOrdersActorIamRequestBuild.Succeeded(new IamTestSeedRequest([], [], actorAccounts));
    }
}

internal sealed record TestSeedOrdersActorIamRequestBuild(
    IamTestSeedRequest Request,
    TestSeedFailure? Failure)
{
    public static TestSeedOrdersActorIamRequestBuild Succeeded(IamTestSeedRequest request)
        => new(request, null);

    public static TestSeedOrdersActorIamRequestBuild Failed(TestSeedFailure failure)
        => new(new IamTestSeedRequest([], [], []), failure);
}
