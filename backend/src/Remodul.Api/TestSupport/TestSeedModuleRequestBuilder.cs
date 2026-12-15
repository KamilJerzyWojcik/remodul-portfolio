using Remodul.Collaboration.Application.TestSupport;
using Remodul.Directories.Application.TestSupport;
using Remodul.Iam.Application.TestSupport;
using Remodul.Orders.Application.TestSupport;

namespace Remodul.Api.TestSupport;

internal static class TestSeedModuleRequestBuilder
{
    public static IamTestSeedRequest BuildInitialIamRequest(TestSeedRequest request)
        => TestSeedIamRequestBuilder.BuildInitialRequest(request);

    public static IamTestSeedRequest BuildOrdersProfileKindIamRequest(TestSeedRequest request)
        => TestSeedIamRequestBuilder.BuildOrdersProfileKindRequest(request);

    public static TestSeedOrdersActorIamRequestBuild BuildOrdersActorIamRequest(
        TestSeedRequest request,
        IReadOnlyDictionary<string, IamTestAccountLookup> accountsByLogin)
        => TestSeedIamRequestBuilder.BuildOrdersActorRequest(request, accountsByLogin);

    public static TestSeedModuleRequestBuild BuildModuleRequests(
        TestSeedRequest request,
        IReadOnlyDictionary<string, IamTestAccountLookup> accountsByLogin)
    {
        var collaboration = TestSeedCollaborationRequestBuilder.Build(request, accountsByLogin);
        if (collaboration.Failure is not null)
            return TestSeedModuleRequestBuild.Failed(collaboration.Failure);

        var directories = TestSeedDirectoriesRequestBuilder.Build(request, accountsByLogin);
        if (directories.Failure is not null)
            return TestSeedModuleRequestBuild.Failed(directories.Failure);

        var orders = TestSeedOrdersRequestBuilder.Build(request, accountsByLogin);
        if (orders.Failure is not null)
            return TestSeedModuleRequestBuild.Failed(orders.Failure);

        return TestSeedModuleRequestBuild.Succeeded(
            collaboration.Request,
            directories.Request,
            orders.Request);
    }
}

internal sealed record TestSeedModuleRequestBuild(
    CollaborationTestSeedRequest Collaboration,
    DirectoriesTestSeedRequest Directories,
    OrdersTestSeedRequest Orders,
    TestSeedFailure? Failure)
{
    public static TestSeedModuleRequestBuild Succeeded(
        CollaborationTestSeedRequest collaboration,
        DirectoriesTestSeedRequest directories,
        OrdersTestSeedRequest orders)
        => new(collaboration, directories, orders, null);

    public static TestSeedModuleRequestBuild Failed(TestSeedFailure failure)
        => new(
            new CollaborationTestSeedRequest([], []),
            new DirectoriesTestSeedRequest([], []),
            new OrdersTestSeedRequest([], [], [], [], []),
            failure);
}
