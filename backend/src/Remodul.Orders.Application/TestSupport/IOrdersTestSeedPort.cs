namespace Remodul.Orders.Application.TestSupport;

public interface IOrdersTestSeedPort
{
    Task<OrdersTestSeedFailure?> Seed(
        OrdersTestSeedRequest request,
        CancellationToken cancellationToken);

    Task<OrdersTestSeedFailure?> SeedForemanWorkDocumentation(
        Guid orderId,
        OrdersForemanWorkDocumentationTestScenario scenario,
        CancellationToken cancellationToken);

    Task<OrdersTestSeedFailure?> ForceOrderStatus(
        Guid orderId,
        string businessStatus,
        string? formStage,
        CancellationToken cancellationToken);
}

public enum OrdersForemanWorkDocumentationTestScenario
{
    Completed = 1,
    PendingBefore = 2,
    PendingBeforeReview = 3,
    DeferredCro = 4,
}

public sealed record OrdersTestSeedRequest(
    IReadOnlyList<OrdersTestActorProfileSeed> Profiles,
    IReadOnlyList<OrdersTestPartnerContactSeed> Partners,
    IReadOnlyList<OrdersTestWarehousemanContactSeed> Warehousemen,
    IReadOnlyList<OrdersTestSubcontractorSeed> Subcontractors,
    IReadOnlyList<OrdersTestWorkerSeed> Workers);

public sealed record OrdersTestActorProfileSeed(
    Guid AccountId,
    string OrdersRole,
    Guid TenantAccountId,
    bool IsActive,
    string? FirstName = null,
    string? LastName = null,
    string? Email = null);

public sealed record OrdersTestPartnerContactSeed(
    Guid AccountId,
    Guid ClientAccountId,
    string ClientRole,
    string FirstName,
    string LastName,
    string Phone,
    string Email,
    bool IsActive);

public sealed record OrdersTestWarehousemanContactSeed(
    Guid AccountId,
    Guid ClientAccountId,
    string ClientRole,
    string FirstName,
    string LastName,
    string Phone,
    string Email,
    bool IsActive);

public sealed record OrdersTestSubcontractorSeed(
    string? Id,
    Guid ContractorAccountId,
    string ContractorRole,
    string FirstName,
    string LastName,
    string Phone,
    string Email,
    string Password,
    bool IsActive);

public sealed record OrdersTestWorkerSeed(
    string? Id,
    Guid ContractorAccountId,
    string ContractorRole,
    string FirstName,
    string LastName,
    string Phone,
    string Email,
    bool IsActive);

public sealed record OrdersTestSeedFailure(string Code, string? Field = null, string? Message = null);
