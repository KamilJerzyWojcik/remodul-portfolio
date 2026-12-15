using Remodul.Collaboration.Application.TestSupport;
using Remodul.Iam.Application.TestSupport;

namespace Remodul.Api.TestSupport;

internal static class TestSeedCollaborationRequestBuilder
{
    public static TestSeedCollaborationRequestBuild Build(
        TestSeedRequest request,
        IReadOnlyDictionary<string, IamTestAccountLookup> accountsByLogin)
    {
        var partnerships = new List<CollaborationTestPartnershipSeed>();
        foreach (var partnership in request.Partnerships ?? [])
        {
            if (!TestSeedAccountResolver.TryGetAccount(
                    partnership.ClientLogin,
                    accountsByLogin,
                    "MISSING_PARTNERSHIP_CLIENT_LOGIN",
                    "UNKNOWN_PARTNERSHIP_CLIENT_LOGIN",
                    out var client,
                    out var failure))
                return TestSeedCollaborationRequestBuild.Failed(failure);

            if (!TestSeedAccountResolver.TryGetAccount(
                    partnership.ContractorLogin,
                    accountsByLogin,
                    "MISSING_PARTNERSHIP_CONTRACTOR_LOGIN",
                    "UNKNOWN_PARTNERSHIP_CONTRACTOR_LOGIN",
                    out var contractor,
                    out failure))
                return TestSeedCollaborationRequestBuild.Failed(failure);

            partnerships.Add(new CollaborationTestPartnershipSeed(
                partnership.Id,
                client.AccountId,
                client.Role,
                contractor.AccountId,
                contractor.Role,
                partnership.IsArchived));
        }

        var contracts = (request.Contracts ?? [])
            .Select(x => new CollaborationTestContractSeed(
                x.Id,
                x.PartnershipId,
                x.TemplateDayOfWeek,
                x.ArrivalFrom,
                x.ArrivalTo,
                x.LeadTimeDays,
                x.CancellationFreeDays,
                x.DeviationsRequireJustification))
            .ToList();

        return TestSeedCollaborationRequestBuild.Succeeded(new CollaborationTestSeedRequest(partnerships, contracts));
    }
}

internal sealed record TestSeedCollaborationRequestBuild(
    CollaborationTestSeedRequest Request,
    TestSeedFailure? Failure)
{
    public static TestSeedCollaborationRequestBuild Succeeded(CollaborationTestSeedRequest request)
        => new(request, null);

    public static TestSeedCollaborationRequestBuild Failed(TestSeedFailure failure)
        => new(new CollaborationTestSeedRequest([], []), failure);
}
