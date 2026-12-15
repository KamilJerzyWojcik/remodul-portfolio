using Remodul.Iam.Application.TestSupport;
using Remodul.Orders.Application.TestSupport;

namespace Remodul.Api.TestSupport;

internal static class TestSeedOrdersRequestBuilder
{
    public static TestSeedOrdersRequestBuild Build(
        TestSeedRequest request,
        IReadOnlyDictionary<string, IamTestAccountLookup> accountsByLogin)
    {
        var profiles = new List<OrdersTestActorProfileSeed>();
        foreach (var profile in request.OrdersProfiles ?? [])
        {
            if (!TestSeedAccountResolver.TryGetAccount(
                    profile.Login,
                    accountsByLogin,
                    "MISSING_ORDERS_V2_LOGIN",
                    "UNKNOWN_ORDERS_V2_LOGIN",
                    out var actor,
                    out var failure))
                return TestSeedOrdersRequestBuild.Failed(failure);

            if (!TestSeedAccountResolver.TryGetAccount(
                    profile.TenantLogin,
                    accountsByLogin,
                    "MISSING_ORDERS_V2_TENANT_LOGIN",
                    "UNKNOWN_ORDERS_V2_TENANT_LOGIN",
                    out var tenant,
                    out failure))
                return TestSeedOrdersRequestBuild.Failed(failure);

            profiles.Add(new OrdersTestActorProfileSeed(
                actor.AccountId,
                profile.OrdersRole,
                tenant.AccountId,
                profile.IsActive,
                profile.FirstName,
                profile.LastName,
                profile.Email));
        }

        var partners = new List<OrdersTestPartnerContactSeed>();
        foreach (var partner in request.OrdersPartners ?? [])
        {
            if (!TestSeedAccountResolver.TryGetAccount(
                    partner.ClientLogin,
                    accountsByLogin,
                    "MISSING_ORDERS_V2_CLIENT_LOGIN",
                    "UNKNOWN_ORDERS_V2_CLIENT_LOGIN",
                    out var client,
                    out var failure))
                return TestSeedOrdersRequestBuild.Failed(failure);

            if (!TestSeedAccountResolver.TryGetAccount(
                    TestSeedAccountResolver.NormalizeEmail(partner.Email),
                    accountsByLogin,
                    "MISSING_ORDERS_V2_PARTNER_EMAIL",
                    "UNKNOWN_ORDERS_V2_LOGIN",
                    out var actor,
                    out failure))
                return TestSeedOrdersRequestBuild.Failed(failure);

            partners.Add(new OrdersTestPartnerContactSeed(
                actor.AccountId,
                client.AccountId,
                client.Role,
                partner.FirstName,
                partner.LastName,
                partner.Phone,
                partner.Email,
                partner.IsActive));
        }

        var warehousemen = new List<OrdersTestWarehousemanContactSeed>();
        foreach (var warehouseman in request.OrdersWarehousemen ?? [])
        {
            if (!TestSeedAccountResolver.TryGetAccount(
                    warehouseman.ClientLogin,
                    accountsByLogin,
                    "MISSING_ORDERS_V2_CLIENT_LOGIN",
                    "UNKNOWN_ORDERS_V2_CLIENT_LOGIN",
                    out var client,
                    out var failure))
                return TestSeedOrdersRequestBuild.Failed(failure);

            if (!TestSeedAccountResolver.TryGetAccount(
                    TestSeedAccountResolver.NormalizeEmail(warehouseman.Email),
                    accountsByLogin,
                    "MISSING_ORDERS_V2_WAREHOUSEMAN_EMAIL",
                    "UNKNOWN_ORDERS_V2_LOGIN",
                    out var actor,
                    out failure))
                return TestSeedOrdersRequestBuild.Failed(failure);

            warehousemen.Add(new OrdersTestWarehousemanContactSeed(
                actor.AccountId,
                client.AccountId,
                client.Role,
                warehouseman.FirstName,
                warehouseman.LastName,
                warehouseman.Phone,
                warehouseman.Email,
                warehouseman.IsActive));
        }

        var subcontractors = new List<OrdersTestSubcontractorSeed>();
        foreach (var subcontractor in request.OrdersSubcontractors ?? [])
        {
            if (!TestSeedAccountResolver.TryGetAccount(
                    subcontractor.ContractorLogin,
                    accountsByLogin,
                    "MISSING_ORDERS_V2_CONTRACTOR_LOGIN",
                    "UNKNOWN_ORDERS_V2_CONTRACTOR_LOGIN",
                    out var contractor,
                    out var failure))
                return TestSeedOrdersRequestBuild.Failed(failure);

            subcontractors.Add(new OrdersTestSubcontractorSeed(
                subcontractor.Id,
                contractor.AccountId,
                contractor.Role,
                subcontractor.FirstName,
                subcontractor.LastName,
                subcontractor.Phone,
                subcontractor.Email,
                subcontractor.Password,
                subcontractor.IsActive));
        }

        var workers = new List<OrdersTestWorkerSeed>();
        foreach (var worker in request.OrdersWorkers ?? [])
        {
            if (!TestSeedAccountResolver.TryGetAccount(
                    worker.ContractorLogin,
                    accountsByLogin,
                    "MISSING_ORDERS_V2_CONTRACTOR_LOGIN",
                    "UNKNOWN_ORDERS_V2_CONTRACTOR_LOGIN",
                    out var contractor,
                    out var failure))
                return TestSeedOrdersRequestBuild.Failed(failure);

            workers.Add(new OrdersTestWorkerSeed(
                worker.Id,
                contractor.AccountId,
                contractor.Role,
                worker.FirstName,
                worker.LastName,
                worker.Phone,
                worker.Email,
                worker.IsActive));
        }

        return TestSeedOrdersRequestBuild.Succeeded(new OrdersTestSeedRequest(
            profiles,
            partners,
            warehousemen,
            subcontractors,
            workers));
    }
}

internal sealed record TestSeedOrdersRequestBuild(
    OrdersTestSeedRequest Request,
    TestSeedFailure? Failure)
{
    public static TestSeedOrdersRequestBuild Succeeded(OrdersTestSeedRequest request)
        => new(request, null);

    public static TestSeedOrdersRequestBuild Failed(TestSeedFailure failure)
        => new(new OrdersTestSeedRequest([], [], [], [], []), failure);
}
