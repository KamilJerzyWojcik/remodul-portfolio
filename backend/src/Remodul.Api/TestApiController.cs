using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Remodul.Api.TestSupport;
using Remodul.Orders.Infrastructure.Time;
using Remodul.SharedKernel.Validation;

[ApiController]
[AllowAnonymous]
[Route("api/test")]
[ApiExplorerSettings(IgnoreApi = true)]
public sealed class TestApiController : ControllerBase
{
    private const int SeedGuidStringMaxLength = 64;
    private const int SeedReferenceMaxLength = 100;

    [HttpPost("reset")]
    public async Task<IResult> Reset(
        [FromServices] ITestApiDataOrchestrator orchestrator,
        [FromServices] IConfiguration config,
        [FromServices] IHostEnvironment env,
        [FromServices] IOrdersClockOverride clockOverride,
        CancellationToken ct)
    {
        if (!IsEnabled(config, env))
            return Results.NotFound();

        var adminLogin = config["Seed:AdminLogin"] ?? "admin";
        var adminPassword = config["Seed:AdminPassword"] ?? "admin";
        var adminCompanyName = config["Seed:AdminCompanyName"] ?? "Admin";

        clockOverride.SetToday(null);

        await orchestrator.ResetAndSeedAdmin(
            adminCompanyName: adminCompanyName,
            adminLogin: adminLogin,
            adminPassword: adminPassword,
            cancellationToken: ct);

        return Results.NoContent();
    }

    [HttpPost("clock")]
    public IResult SetClock(
        SetClockRequest request,
        [FromServices] IConfiguration config,
        [FromServices] IHostEnvironment env,
        [FromServices] IOrdersClockOverride clockOverride)
    {
        if (!IsEnabled(config, env))
            return Results.NotFound();

        if (!clockOverride.IsEnabled)
            return Results.NotFound();

        if (string.IsNullOrWhiteSpace(request.Today))
        {
            clockOverride.SetToday(null);
            return Results.NoContent();
        }

        if (!ApiParsingRules.TryParseDate(request.Today, out var parsedDate))
            return ApiErrorRules.ApiBadRequest("INVALID_DATE", [new ApiFieldError("today", "Expected format: yyyy-MM-dd.")]);

        clockOverride.SetToday(parsedDate);
        return Results.NoContent();
    }

    [HttpPost("seed")]
    public async Task<IResult> Seed(
        SeedRequest request,
        [FromServices] ITestApiDataOrchestrator orchestrator,
        [FromServices] IConfiguration config,
        [FromServices] IHostEnvironment env,
        CancellationToken ct)
    {
        if (!IsEnabled(config, env))
            return Results.NotFound();

        var validationErrors = ValidateSeedRequest(request);
        if (validationErrors.Count > 0)
            return ApiBadRequest("VALIDATION_REQUIRED_FIELD", validationErrors);

        var failure = await orchestrator.Seed(MapRequest(request), ct);
        if (failure is null)
            return Results.NoContent();

        if (!string.IsNullOrWhiteSpace(failure.Field))
            return ApiErrorRules.ApiBadRequest(
                failure.Code,
                [new ApiFieldError(failure.Field, failure.Message ?? "Invalid field value.")]);

        return Results.BadRequest(new { code = failure.Code });
    }

    [HttpPost("orders-v2/orders/{orderId:guid}/seed-complete-foreman-work-documentation")]
    public async Task<IResult> SeedCompletedForemanWorkDocumentation(
        Guid orderId,
        [FromServices] ITestApiDataOrchestrator orchestrator,
        [FromServices] IConfiguration config,
        [FromServices] IHostEnvironment env,
        CancellationToken ct)
    {
        if (!IsEnabled(config, env))
            return Results.NotFound();

        var failure = await orchestrator.SeedCompletedForemanWorkDocumentation(orderId, ct);
        if (failure is null)
            return Results.NoContent();

        if (!string.IsNullOrWhiteSpace(failure.Field))
            return ApiErrorRules.ApiBadRequest(
                failure.Code,
                [new ApiFieldError(failure.Field, failure.Message ?? "Invalid field value.")]);

        return Results.BadRequest(new { code = failure.Code });
    }

    [HttpPost("orders-v2/orders/{orderId:guid}/seed-pending-foreman-before-work-documentation")]
    public async Task<IResult> SeedPendingForemanBeforeWorkDocumentation(
        Guid orderId,
        [FromServices] ITestApiDataOrchestrator orchestrator,
        [FromServices] IConfiguration config,
        [FromServices] IHostEnvironment env,
        CancellationToken ct)
    {
        if (!IsEnabled(config, env))
            return Results.NotFound();

        var failure = await orchestrator.SeedPendingForemanBeforeWorkDocumentation(orderId, ct);
        if (failure is null)
            return Results.NoContent();

        if (!string.IsNullOrWhiteSpace(failure.Field))
            return ApiErrorRules.ApiBadRequest(
                failure.Code,
                [new ApiFieldError(failure.Field, failure.Message ?? "Invalid field value.")]);

        return Results.BadRequest(new { code = failure.Code });
    }

    [HttpPost("orders-v2/orders/{orderId:guid}/seed-pending-foreman-before-review")]
    public async Task<IResult> SeedPendingForemanBeforeReview(
        Guid orderId,
        [FromServices] ITestApiDataOrchestrator orchestrator,
        [FromServices] IConfiguration config,
        [FromServices] IHostEnvironment env,
        CancellationToken ct)
    {
        if (!IsEnabled(config, env))
            return Results.NotFound();

        var failure = await orchestrator.SeedPendingForemanBeforeReview(orderId, ct);
        if (failure is null)
            return Results.NoContent();

        if (!string.IsNullOrWhiteSpace(failure.Field))
            return ApiErrorRules.ApiBadRequest(
                failure.Code,
                [new ApiFieldError(failure.Field, failure.Message ?? "Invalid field value.")]);

        return Results.BadRequest(new { code = failure.Code });
    }

    [HttpPost("orders-v2/orders/{orderId:guid}/seed-deferred-foreman-cro-work-documentation")]
    public async Task<IResult> SeedDeferredForemanCroWorkDocumentation(
        Guid orderId,
        [FromServices] ITestApiDataOrchestrator orchestrator,
        [FromServices] IConfiguration config,
        [FromServices] IHostEnvironment env,
        CancellationToken ct)
    {
        if (!IsEnabled(config, env))
            return Results.NotFound();

        var failure = await orchestrator.SeedDeferredForemanCroWorkDocumentation(orderId, ct);
        if (failure is null)
            return Results.NoContent();

        if (!string.IsNullOrWhiteSpace(failure.Field))
            return ApiErrorRules.ApiBadRequest(
                failure.Code,
                [new ApiFieldError(failure.Field, failure.Message ?? "Invalid field value.")]);

        return Results.BadRequest(new { code = failure.Code });
    }

    [HttpPost("orders-v2/orders/{orderId:guid}/force-status")]
    public async Task<IResult> ForceOrdersV2Status(
        Guid orderId,
        ForceOrdersV2StatusRequest request,
        [FromServices] ITestApiDataOrchestrator orchestrator,
        [FromServices] IConfiguration config,
        [FromServices] IHostEnvironment env,
        CancellationToken ct)
    {
        if (!IsEnabled(config, env))
            return Results.NotFound();

        var failure = await orchestrator.ForceOrdersV2Status(orderId, request.BusinessStatus, request.FormStage, ct);
        if (failure is null)
            return Results.NoContent();

        if (!string.IsNullOrWhiteSpace(failure.Field))
            return ApiErrorRules.ApiBadRequest(
                failure.Code,
                [new ApiFieldError(failure.Field, failure.Message ?? "Invalid field value.")]);

        return Results.BadRequest(new { code = failure.Code });
    }

    private static TestSeedRequest MapRequest(SeedRequest request)
        => new(
            Accounts: request.Accounts?.Select(x => new TestSeedAccount(x.CompanyName, x.Login, x.Password, x.Role, x.Status)).ToList(),
            Partnerships: request.Partnerships?.Select(x => new TestSeedPartnership(x.Id, x.ClientLogin, x.ContractorLogin, x.IsArchived)).ToList(),
            Contracts: request.Contracts?.Select(x => new TestSeedContract(
                x.Id,
                x.PartnershipId,
                x.TemplateDayOfWeek,
                x.ArrivalFrom,
                x.ArrivalTo,
                x.LeadTimeDays,
                x.CancellationFreeDays,
                x.DeviationsRequireJustification)).ToList(),
            OrdersProfiles: request.OrdersV2Profiles?.Select(x => new TestSeedOrdersProfile(
                x.Login,
                x.OrdersRole,
                x.TenantLogin,
                x.IsActive,
                x.FirstName,
                x.LastName,
                x.Email)).ToList(),
            OrdersPartners: request.OrdersV2Partners?.Select(x => new TestSeedOrdersPartner(
                x.Id,
                x.ClientLogin,
                x.FirstName,
                x.LastName,
                x.Phone,
                x.Email,
                x.Password,
                x.IsActive)).ToList(),
            OrdersWarehousemen: request.OrdersV2Warehousemen?.Select(x => new TestSeedOrdersWarehouseman(
                x.Id,
                x.ClientLogin,
                x.FirstName,
                x.LastName,
                x.Phone,
                x.Email,
                x.Password,
                x.IsActive)).ToList(),
            OrdersSubcontractors: request.OrdersV2Subcontractors?.Select(x => new TestSeedOrdersSubcontractor(
                x.Id,
                x.ContractorLogin,
                x.FirstName,
                x.LastName,
                x.Phone,
                x.Email,
                x.Password,
                x.IsActive)).ToList(),
            OrdersWorkers: request.OrdersV2Workers?.Select(x => new TestSeedOrdersWorker(
                x.Id,
                x.ContractorLogin,
                x.FirstName,
                x.LastName,
                x.Phone,
                x.Email,
                x.IsActive)).ToList(),
            Foremen: request.Foremen?.Select(x => new TestSeedForeman(x.ContractorLogin, x.FirstName, x.LastName, x.Phone, x.Reference)).ToList(),
            ForemanBookings: request.ForemanBookings?.Select(x => new TestSeedForemanBooking(x.ForemanReference, x.Date)).ToList());

    private static IResult ApiBadRequest(string code, IReadOnlyList<ApiFieldError> fieldErrors)
        => Results.Json(new ApiErrorResponse(code, code, fieldErrors), statusCode: StatusCodes.Status400BadRequest);

    private static List<ApiFieldError> ValidateSeedRequest(SeedRequest request)
    {
        var errors = new List<(string Field, string Message)>();

        ValidateAccounts(request.Accounts, errors);
        ValidatePartnerships(request.Partnerships, errors);
        ValidateContracts(request.Contracts, errors);
        ValidateOrdersProfiles(request.OrdersV2Profiles, errors);
        ValidateOrdersPartners(request.OrdersV2Partners, errors);
        ValidateOrdersWarehousemen(request.OrdersV2Warehousemen, errors);
        ValidateOrdersSubcontractors(request.OrdersV2Subcontractors, errors);
        ValidateOrdersWorkers(request.OrdersV2Workers, errors);
        ValidateForemen(request.Foremen, errors);
        ValidateForemanBookings(request.ForemanBookings, errors);

        return errors.Select(error => new ApiFieldError(error.Field, error.Message)).ToList();
    }

    private static void ValidateAccounts(IReadOnlyList<SeedAccount>? accounts, List<(string Field, string Message)> errors)
    {
        if (accounts is null)
            return;

        for (var index = 0; index < accounts.Count; index++)
        {
            var account = accounts[index];
            CommonInputValidation.AddRequiredText(errors, $"accounts[{index}].companyName", account.CompanyName, CommonInputValidation.CompanyNameMaxLength);
            CommonInputValidation.AddLogin(errors, $"accounts[{index}].login", account.Login);
            AddSeedPassword(errors, $"accounts[{index}].password", account.Password, required: true);
        }
    }

    private static void ValidatePartnerships(IReadOnlyList<SeedPartnership>? partnerships, List<(string Field, string Message)> errors)
    {
        if (partnerships is null)
            return;

        for (var index = 0; index < partnerships.Count; index++)
        {
            var partnership = partnerships[index];
            AddOptionalMaxLength(errors, $"partnerships[{index}].id", partnership.Id, SeedGuidStringMaxLength);
            CommonInputValidation.AddLogin(errors, $"partnerships[{index}].clientLogin", partnership.ClientLogin);
            CommonInputValidation.AddLogin(errors, $"partnerships[{index}].contractorLogin", partnership.ContractorLogin);
        }
    }

    private static void ValidateContracts(IReadOnlyList<SeedContract>? contracts, List<(string Field, string Message)> errors)
    {
        if (contracts is null)
            return;

        for (var index = 0; index < contracts.Count; index++)
        {
            var contract = contracts[index];
            AddOptionalMaxLength(errors, $"contracts[{index}].id", contract.Id, SeedGuidStringMaxLength);
            AddOptionalMaxLength(errors, $"contracts[{index}].partnershipId", contract.PartnershipId, SeedGuidStringMaxLength);
        }
    }

    private static void ValidateOrdersProfiles(IReadOnlyList<SeedOrdersV2Profile>? profiles, List<(string Field, string Message)> errors)
    {
        if (profiles is null)
            return;

        for (var index = 0; index < profiles.Count; index++)
        {
            var profile = profiles[index];
            CommonInputValidation.AddLogin(errors, $"ordersV2Profiles[{index}].login", profile.Login);
            CommonInputValidation.AddLogin(errors, $"ordersV2Profiles[{index}].tenantLogin", profile.TenantLogin);
            AddOptionalMaxLength(errors, $"ordersV2Profiles[{index}].firstName", profile.FirstName, CommonInputValidation.PersonNameMaxLength);
            AddOptionalMaxLength(errors, $"ordersV2Profiles[{index}].lastName", profile.LastName, CommonInputValidation.PersonNameMaxLength);
            AddOptionalEmail(errors, $"ordersV2Profiles[{index}].email", profile.Email);
        }
    }

    private static void ValidateOrdersPartners(IReadOnlyList<SeedOrdersV2Partner>? partners, List<(string Field, string Message)> errors)
    {
        if (partners is null)
            return;

        for (var index = 0; index < partners.Count; index++)
        {
            var partner = partners[index];
            AddOptionalMaxLength(errors, $"ordersV2Partners[{index}].id", partner.Id, SeedGuidStringMaxLength);
            CommonInputValidation.AddLogin(errors, $"ordersV2Partners[{index}].clientLogin", partner.ClientLogin);
            CommonInputValidation.AddRequiredText(errors, $"ordersV2Partners[{index}].firstName", partner.FirstName, CommonInputValidation.PersonNameMaxLength);
            CommonInputValidation.AddRequiredText(errors, $"ordersV2Partners[{index}].lastName", partner.LastName, CommonInputValidation.PersonNameMaxLength);
            CommonInputValidation.AddPhone(errors, $"ordersV2Partners[{index}].phone", partner.Phone);
            CommonInputValidation.AddEmail(errors, $"ordersV2Partners[{index}].email", partner.Email);
            AddSeedPassword(errors, $"ordersV2Partners[{index}].password", partner.Password, required: true);
        }
    }

    private static void ValidateOrdersWarehousemen(IReadOnlyList<SeedOrdersV2Warehouseman>? warehousemen, List<(string Field, string Message)> errors)
    {
        if (warehousemen is null)
            return;

        for (var index = 0; index < warehousemen.Count; index++)
        {
            var warehouseman = warehousemen[index];
            AddOptionalMaxLength(errors, $"ordersV2Warehousemen[{index}].id", warehouseman.Id, SeedGuidStringMaxLength);
            CommonInputValidation.AddLogin(errors, $"ordersV2Warehousemen[{index}].clientLogin", warehouseman.ClientLogin);
            CommonInputValidation.AddRequiredText(errors, $"ordersV2Warehousemen[{index}].firstName", warehouseman.FirstName, CommonInputValidation.PersonNameMaxLength);
            CommonInputValidation.AddRequiredText(errors, $"ordersV2Warehousemen[{index}].lastName", warehouseman.LastName, CommonInputValidation.PersonNameMaxLength);
            CommonInputValidation.AddPhone(errors, $"ordersV2Warehousemen[{index}].phone", warehouseman.Phone);
            CommonInputValidation.AddEmail(errors, $"ordersV2Warehousemen[{index}].email", warehouseman.Email);
            AddSeedPassword(errors, $"ordersV2Warehousemen[{index}].password", warehouseman.Password, required: true);
        }
    }

    private static void ValidateOrdersSubcontractors(IReadOnlyList<SeedOrdersV2Subcontractor>? subcontractors, List<(string Field, string Message)> errors)
    {
        if (subcontractors is null)
            return;

        for (var index = 0; index < subcontractors.Count; index++)
        {
            var subcontractor = subcontractors[index];
            AddOptionalMaxLength(errors, $"ordersV2Subcontractors[{index}].id", subcontractor.Id, SeedGuidStringMaxLength);
            CommonInputValidation.AddLogin(errors, $"ordersV2Subcontractors[{index}].contractorLogin", subcontractor.ContractorLogin);
            CommonInputValidation.AddRequiredText(errors, $"ordersV2Subcontractors[{index}].firstName", subcontractor.FirstName, CommonInputValidation.PersonNameMaxLength);
            CommonInputValidation.AddRequiredText(errors, $"ordersV2Subcontractors[{index}].lastName", subcontractor.LastName, CommonInputValidation.PersonNameMaxLength);
            CommonInputValidation.AddPhone(errors, $"ordersV2Subcontractors[{index}].phone", subcontractor.Phone);
            CommonInputValidation.AddEmail(errors, $"ordersV2Subcontractors[{index}].email", subcontractor.Email);
            AddSeedPassword(errors, $"ordersV2Subcontractors[{index}].password", subcontractor.Password, required: true);
        }
    }

    private static void ValidateOrdersWorkers(IReadOnlyList<SeedOrdersV2Worker>? workers, List<(string Field, string Message)> errors)
    {
        if (workers is null)
            return;

        for (var index = 0; index < workers.Count; index++)
        {
            var worker = workers[index];
            AddOptionalMaxLength(errors, $"ordersV2Workers[{index}].id", worker.Id, SeedGuidStringMaxLength);
            CommonInputValidation.AddLogin(errors, $"ordersV2Workers[{index}].contractorLogin", worker.ContractorLogin);
            CommonInputValidation.AddRequiredText(errors, $"ordersV2Workers[{index}].firstName", worker.FirstName, CommonInputValidation.PersonNameMaxLength);
            CommonInputValidation.AddRequiredText(errors, $"ordersV2Workers[{index}].lastName", worker.LastName, CommonInputValidation.PersonNameMaxLength);
            CommonInputValidation.AddPhone(errors, $"ordersV2Workers[{index}].phone", worker.Phone);
            CommonInputValidation.AddEmail(errors, $"ordersV2Workers[{index}].email", worker.Email);
        }
    }

    private static void ValidateForemen(IReadOnlyList<SeedForeman>? foremen, List<(string Field, string Message)> errors)
    {
        if (foremen is null)
            return;

        for (var index = 0; index < foremen.Count; index++)
        {
            var foreman = foremen[index];
            CommonInputValidation.AddLogin(errors, $"foremen[{index}].contractorLogin", foreman.ContractorLogin);
            CommonInputValidation.AddRequiredText(errors, $"foremen[{index}].firstName", foreman.FirstName, CommonInputValidation.PersonNameMaxLength);
            CommonInputValidation.AddRequiredText(errors, $"foremen[{index}].lastName", foreman.LastName, CommonInputValidation.PersonNameMaxLength);
            CommonInputValidation.AddPhone(errors, $"foremen[{index}].phone", foreman.Phone);
            AddOptionalMaxLength(errors, $"foremen[{index}].reference", foreman.Reference, SeedReferenceMaxLength);
        }
    }

    private static void ValidateForemanBookings(IReadOnlyList<SeedForemanBooking>? bookings, List<(string Field, string Message)> errors)
    {
        if (bookings is null)
            return;

        for (var index = 0; index < bookings.Count; index++)
        {
            AddOptionalMaxLength(errors, $"foremanBookings[{index}].foremanReference", bookings[index].ForemanReference, SeedReferenceMaxLength);
        }
    }

    private static void AddOptionalMaxLength(List<(string Field, string Message)> errors, string field, string? value, int maxLength)
    {
        if (string.IsNullOrWhiteSpace(value))
            return;

        if (value.Trim().Length > maxLength)
            errors.Add((field, $"Maximum length is {maxLength}."));
    }

    private static void AddOptionalEmail(List<(string Field, string Message)> errors, string field, string? value)
    {
        if (string.IsNullOrWhiteSpace(value))
            return;

        CommonInputValidation.AddEmail(errors, field, value);
    }

    private static void AddSeedPassword(List<(string Field, string Message)> errors, string field, string? value, bool required)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            if (required)
                errors.Add((field, "Required."));

            return;
        }

        if (CommonInputValidation.Normalize(value).Length > CommonInputValidation.PasswordMaxLength)
            errors.Add((field, $"Maximum length is {CommonInputValidation.PasswordMaxLength}."));
    }

    private static bool IsEnabled(IConfiguration config, IHostEnvironment env)
        => TestApiAccessPolicy.IsEnabled(config, env);
}
