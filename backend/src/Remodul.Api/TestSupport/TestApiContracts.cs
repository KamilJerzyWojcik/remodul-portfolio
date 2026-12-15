namespace Remodul.Api.TestSupport;

public sealed record TestSeedRequest(
    IReadOnlyList<TestSeedAccount>? Accounts = null,
    IReadOnlyList<TestSeedPartnership>? Partnerships = null,
    IReadOnlyList<TestSeedContract>? Contracts = null,
    IReadOnlyList<TestSeedOrdersProfile>? OrdersProfiles = null,
    IReadOnlyList<TestSeedOrdersPartner>? OrdersPartners = null,
    IReadOnlyList<TestSeedOrdersWarehouseman>? OrdersWarehousemen = null,
    IReadOnlyList<TestSeedOrdersSubcontractor>? OrdersSubcontractors = null,
    IReadOnlyList<TestSeedOrdersWorker>? OrdersWorkers = null,
    IReadOnlyList<TestSeedForeman>? Foremen = null,
    IReadOnlyList<TestSeedForemanBooking>? ForemanBookings = null);

public sealed record TestSeedAccount(string CompanyName, string Login, string Password, string Role, string Status);
public sealed record TestSeedPartnership(string? Id, string ClientLogin, string ContractorLogin, bool IsArchived = false);
public sealed record TestSeedContract(
    string? Id,
    string PartnershipId,
    int TemplateDayOfWeek,
    string ArrivalFrom,
    string ArrivalTo,
    int LeadTimeDays,
    int CancellationFreeDays = 3,
    bool DeviationsRequireJustification = true);
public sealed record TestSeedOrdersProfile(
    string Login,
    string OrdersRole,
    string TenantLogin,
    bool IsActive = true,
    string? FirstName = null,
    string? LastName = null,
    string? Email = null);

public sealed record TestSeedOrdersPartner(
    string? Id,
    string ClientLogin,
    string FirstName,
    string LastName,
    string Phone,
    string Email,
    string Password,
    bool IsActive = true);

public sealed record TestSeedOrdersWarehouseman(
    string? Id,
    string ClientLogin,
    string FirstName,
    string LastName,
    string Phone,
    string Email,
    string Password,
    bool IsActive = true);

public sealed record TestSeedOrdersSubcontractor(
    string? Id,
    string ContractorLogin,
    string FirstName,
    string LastName,
    string Phone,
    string Email,
    string Password,
    bool IsActive = true);

public sealed record TestSeedOrdersWorker(
    string? Id,
    string ContractorLogin,
    string FirstName,
    string LastName,
    string Phone,
    string Email,
    bool IsActive = true);

public sealed record TestSeedForeman(string ContractorLogin, string FirstName, string LastName, string Phone, string? Reference = null);
public sealed record TestSeedForemanBooking(string ForemanReference, string Date);

public sealed record TestSeedFailure(string Code, string? Field = null, string? Message = null);

public interface ITestApiDataOrchestrator
{
    Task ResetAndSeedAdmin(string adminCompanyName, string adminLogin, string adminPassword, CancellationToken cancellationToken);
    Task<TestSeedFailure?> Seed(TestSeedRequest request, CancellationToken cancellationToken);
    Task<TestSeedFailure?> SeedCompletedForemanWorkDocumentation(Guid orderId, CancellationToken cancellationToken);
    Task<TestSeedFailure?> SeedPendingForemanBeforeWorkDocumentation(Guid orderId, CancellationToken cancellationToken);
    Task<TestSeedFailure?> SeedPendingForemanBeforeReview(Guid orderId, CancellationToken cancellationToken);
    Task<TestSeedFailure?> SeedDeferredForemanCroWorkDocumentation(Guid orderId, CancellationToken cancellationToken);
    Task<TestSeedFailure?> ForceOrdersV2Status(Guid orderId, string businessStatus, string? formStage, CancellationToken cancellationToken);
}
