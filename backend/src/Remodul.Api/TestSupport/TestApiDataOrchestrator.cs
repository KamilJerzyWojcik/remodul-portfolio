using Remodul.Collaboration.Application.TestSupport;
using Remodul.Directories.Application.TestSupport;
using Remodul.Iam.Application.TestSupport;
using Remodul.Orders.Application.TestSupport;

namespace Remodul.Api.TestSupport;

public sealed class TestApiDataOrchestrator(
    ITestDatabaseResetter databaseResetter,
    IIamTestSeedPort iamSeedPort,
    ICollaborationTestSeedPort collaborationSeedPort,
    IDirectoriesTestSeedPort directoriesSeedPort,
    IOrdersTestSeedPort ordersSeedPort) : ITestApiDataOrchestrator
{
    public async Task ResetAndSeedAdmin(
        string adminCompanyName,
        string adminLogin,
        string adminPassword,
        CancellationToken cancellationToken)
    {
        await databaseResetter.Reset(cancellationToken);
        await iamSeedPort.SeedAdmin(adminCompanyName, adminLogin, adminPassword, cancellationToken);
    }

    public async Task<TestSeedFailure?> Seed(TestSeedRequest request, CancellationToken cancellationToken)
    {
        var initialIam = await iamSeedPort.Seed(
            TestSeedModuleRequestBuilder.BuildInitialIamRequest(request),
            cancellationToken);
        if (initialIam.Failure is not null)
            return Map(initialIam.Failure);

        var actorAccounts = TestSeedModuleRequestBuilder.BuildOrdersActorIamRequest(request, initialIam.AccountsByLogin);
        if (actorAccounts.Failure is not null)
            return actorAccounts.Failure;

        var finalIam = actorAccounts.Request.OrdersActorAccounts.Count == 0
            ? initialIam
            : await iamSeedPort.Seed(actorAccounts.Request, cancellationToken);
        if (finalIam.Failure is not null)
            return Map(finalIam.Failure);

        var moduleRequests = TestSeedModuleRequestBuilder.BuildModuleRequests(request, finalIam.AccountsByLogin);
        if (moduleRequests.Failure is not null)
            return moduleRequests.Failure;

        var collaborationFailure = await collaborationSeedPort.Seed(moduleRequests.Collaboration, cancellationToken);
        if (collaborationFailure is not null)
            return Map(collaborationFailure);

        var directoriesResult = await directoriesSeedPort.Seed(moduleRequests.Directories, cancellationToken);
        if (directoriesResult.Failure is not null)
            return Map(directoriesResult.Failure);

        var ordersFailure = await ordersSeedPort.Seed(moduleRequests.Orders, cancellationToken);
        if (ordersFailure is not null)
            return Map(ordersFailure);

        var profileKindRequest = TestSeedModuleRequestBuilder.BuildOrdersProfileKindIamRequest(request);
        if (profileKindRequest.OrdersActorProfileLogins.Count == 0)
            return null;

        var profileKind = await iamSeedPort.Seed(profileKindRequest, cancellationToken);
        return profileKind.Failure is null ? null : Map(profileKind.Failure);
    }

    public Task<TestSeedFailure?> SeedCompletedForemanWorkDocumentation(Guid orderId, CancellationToken cancellationToken)
        => SeedForemanWorkDocumentation(orderId, OrdersForemanWorkDocumentationTestScenario.Completed, cancellationToken);

    public Task<TestSeedFailure?> SeedPendingForemanBeforeWorkDocumentation(Guid orderId, CancellationToken cancellationToken)
        => SeedForemanWorkDocumentation(orderId, OrdersForemanWorkDocumentationTestScenario.PendingBefore, cancellationToken);

    public Task<TestSeedFailure?> SeedPendingForemanBeforeReview(Guid orderId, CancellationToken cancellationToken)
        => SeedForemanWorkDocumentation(orderId, OrdersForemanWorkDocumentationTestScenario.PendingBeforeReview, cancellationToken);

    public Task<TestSeedFailure?> SeedDeferredForemanCroWorkDocumentation(Guid orderId, CancellationToken cancellationToken)
        => SeedForemanWorkDocumentation(orderId, OrdersForemanWorkDocumentationTestScenario.DeferredCro, cancellationToken);

    public async Task<TestSeedFailure?> ForceOrdersV2Status(
        Guid orderId,
        string businessStatus,
        string? formStage,
        CancellationToken cancellationToken)
    {
        var failure = await ordersSeedPort.ForceOrderStatus(orderId, businessStatus, formStage, cancellationToken);
        return failure is null ? null : Map(failure);
    }

    private async Task<TestSeedFailure?> SeedForemanWorkDocumentation(
        Guid orderId,
        OrdersForemanWorkDocumentationTestScenario scenario,
        CancellationToken cancellationToken)
    {
        var failure = await ordersSeedPort.SeedForemanWorkDocumentation(orderId, scenario, cancellationToken);
        return failure is null ? null : Map(failure);
    }

    private static TestSeedFailure Map(IamTestSeedFailure failure)
        => new(failure.Code, failure.Field, failure.Message);

    private static TestSeedFailure Map(CollaborationTestSeedFailure failure)
        => new(failure.Code, failure.Field, failure.Message);

    private static TestSeedFailure Map(DirectoriesTestSeedFailure failure)
        => new(failure.Code, failure.Field, failure.Message);

    private static TestSeedFailure Map(OrdersTestSeedFailure failure)
        => new(failure.Code, failure.Field, failure.Message);
}

public sealed class DisabledTestApiDataOrchestrator : ITestApiDataOrchestrator
{
    public Task ResetAndSeedAdmin(string adminCompanyName, string adminLogin, string adminPassword, CancellationToken cancellationToken)
        => throw new InvalidOperationException("Test API data orchestrator is disabled outside enabled local/test environments.");

    public Task<TestSeedFailure?> Seed(TestSeedRequest request, CancellationToken cancellationToken)
        => throw new InvalidOperationException("Test API data orchestrator is disabled outside enabled local/test environments.");

    public Task<TestSeedFailure?> SeedCompletedForemanWorkDocumentation(Guid orderId, CancellationToken cancellationToken)
        => throw new InvalidOperationException("Test API data orchestrator is disabled outside enabled local/test environments.");

    public Task<TestSeedFailure?> SeedPendingForemanBeforeWorkDocumentation(Guid orderId, CancellationToken cancellationToken)
        => throw new InvalidOperationException("Test API data orchestrator is disabled outside enabled local/test environments.");

    public Task<TestSeedFailure?> SeedPendingForemanBeforeReview(Guid orderId, CancellationToken cancellationToken)
        => throw new InvalidOperationException("Test API data orchestrator is disabled outside enabled local/test environments.");

    public Task<TestSeedFailure?> SeedDeferredForemanCroWorkDocumentation(Guid orderId, CancellationToken cancellationToken)
        => throw new InvalidOperationException("Test API data orchestrator is disabled outside enabled local/test environments.");

    public Task<TestSeedFailure?> ForceOrdersV2Status(Guid orderId, string businessStatus, string? formStage, CancellationToken cancellationToken)
        => throw new InvalidOperationException("Test API data orchestrator is disabled outside enabled local/test environments.");
}
