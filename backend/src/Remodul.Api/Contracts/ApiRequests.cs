public sealed record SeedRequest(
    IReadOnlyList<SeedAccount>? Accounts = null,
    IReadOnlyList<SeedPartnership>? Partnerships = null,
    IReadOnlyList<SeedContract>? Contracts = null,
    IReadOnlyList<SeedOrdersV2Profile>? OrdersV2Profiles = null,
    IReadOnlyList<SeedOrdersV2Partner>? OrdersV2Partners = null,
    IReadOnlyList<SeedOrdersV2Warehouseman>? OrdersV2Warehousemen = null,
    IReadOnlyList<SeedOrdersV2Subcontractor>? OrdersV2Subcontractors = null,
    IReadOnlyList<SeedOrdersV2Worker>? OrdersV2Workers = null,
    IReadOnlyList<SeedForeman>? Foremen = null,
    IReadOnlyList<SeedForemanBooking>? ForemanBookings = null);
public sealed record SeedAccount(string CompanyName, string Login, string Password, string Role, string Status);
public sealed record SeedPartnership(string? Id, string ClientLogin, string ContractorLogin, bool IsArchived = false);
public sealed record SeedContract(
    string? Id,
    string PartnershipId,
    int TemplateDayOfWeek,
    string ArrivalFrom,
    string ArrivalTo,
    int LeadTimeDays,
    int CancellationFreeDays = 3,
    bool DeviationsRequireJustification = true);
public sealed record SeedOrdersV2Profile(
    string Login,
    string OrdersRole,
    string TenantLogin,
    bool IsActive = true,
    string? FirstName = null,
    string? LastName = null,
    string? Email = null);
public sealed record SeedOrdersV2Partner(
    string? Id,
    string ClientLogin,
    string FirstName,
    string LastName,
    string Phone,
    string Email,
    string Password,
    bool IsActive = true);
public sealed record SeedOrdersV2Warehouseman(
    string? Id,
    string ClientLogin,
    string FirstName,
    string LastName,
    string Phone,
    string Email,
    string Password,
    bool IsActive = true);
public sealed record SeedOrdersV2Subcontractor(
    string? Id,
    string ContractorLogin,
    string FirstName,
    string LastName,
    string Phone,
    string Email,
    string Password,
    bool IsActive = true);
public sealed record SeedOrdersV2Worker(
    string? Id,
    string ContractorLogin,
    string FirstName,
    string LastName,
    string Phone,
    string Email,
    bool IsActive = true);
public sealed record SeedForeman(string ContractorLogin, string FirstName, string LastName, string Phone, string? Reference = null);
public sealed record SeedForemanBooking(string ForemanReference, string Date);
public sealed record SetClockRequest(string? Today);
public sealed record ForceOrdersV2StatusRequest(string BusinessStatus, string? FormStage = null);
public sealed record ApiErrorResponse(string Code, string Message, IReadOnlyList<ApiFieldError> FieldErrors);
public sealed record ApiFieldError(string Field, string Message);
