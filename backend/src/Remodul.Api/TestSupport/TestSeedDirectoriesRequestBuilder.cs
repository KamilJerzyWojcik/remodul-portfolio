using Remodul.Directories.Application.TestSupport;
using Remodul.Iam.Application.TestSupport;

namespace Remodul.Api.TestSupport;

internal static class TestSeedDirectoriesRequestBuilder
{
    public static TestSeedDirectoriesRequestBuild Build(
        TestSeedRequest request,
        IReadOnlyDictionary<string, IamTestAccountLookup> accountsByLogin)
    {
        var foremen = new List<DirectoriesTestForemanSeed>();
        foreach (var foreman in request.Foremen ?? [])
        {
            if (!TestSeedAccountResolver.TryGetAccount(
                    foreman.ContractorLogin,
                    accountsByLogin,
                    missingCode: "UNKNOWN_CONTRACTOR_LOGIN",
                    unknownCode: "UNKNOWN_CONTRACTOR_LOGIN",
                    out var owner,
                    out var failure))
                return TestSeedDirectoriesRequestBuild.Failed(failure);

            foremen.Add(new DirectoriesTestForemanSeed(
                owner.AccountId,
                owner.Role,
                foreman.FirstName,
                foreman.LastName,
                foreman.Phone,
                foreman.Reference));
        }

        var bookings = (request.ForemanBookings ?? [])
            .Select(x => new DirectoriesTestForemanBookingSeed(x.ForemanReference, x.Date))
            .ToList();

        return TestSeedDirectoriesRequestBuild.Succeeded(new DirectoriesTestSeedRequest(foremen, bookings));
    }
}

internal sealed record TestSeedDirectoriesRequestBuild(
    DirectoriesTestSeedRequest Request,
    TestSeedFailure? Failure)
{
    public static TestSeedDirectoriesRequestBuild Succeeded(DirectoriesTestSeedRequest request)
        => new(request, null);

    public static TestSeedDirectoriesRequestBuild Failed(TestSeedFailure failure)
        => new(new DirectoriesTestSeedRequest([], []), failure);
}
