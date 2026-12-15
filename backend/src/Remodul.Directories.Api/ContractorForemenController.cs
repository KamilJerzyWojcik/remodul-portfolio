using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Remodul.Directories.Api.Contracts;
using Remodul.Directories.Api.Support;
using Remodul.Directories.Application.Contractor;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Domain.Workflow;
using Remodul.SharedKernel.Validation;

namespace Remodul.Directories.Api;

[ApiController]
[Authorize(Policy = "ContractorOnly")]
[Route("api/contractor")]
public sealed class ContractorForemenController : ControllerBase
{
    [HttpPost("foremen")]
    public async Task<IResult> CreateForeman(
        CreateForemanRequest request,
        [FromServices] CreateForeman createForeman,
        [FromServices] IOrdersCoreAuthorizationService ordersAuthorization,
        CancellationToken ct)
    {
        var coordinator = await ResolveCoordinator(ordersAuthorization, ct);
        if (coordinator is null)
            return ApiErrorRules.ApiForbidden();

        var validationErrors = ValidateCreateForemanRequest(request);
        if (validationErrors.Count > 0)
            return ApiErrorRules.ApiBadRequest("VALIDATION_REQUIRED_FIELD", validationErrors);

        var result = await createForeman.Handle(new CreateForemanCommand(
            coordinator.TenantAccountId,
            CommonInputValidation.Normalize(request.FirstName),
            CommonInputValidation.Normalize(request.LastName),
            CommonInputValidation.Normalize(request.Phone)), ct);

        return result switch
        {
            CreateForemanResult.Success success => Results.Ok(new { foremanId = success.Response.ForemanId }),
            CreateForemanResult.InvalidRequest => Results.BadRequest(new { code = "INVALID_REQUEST" }),
            _ => Results.Problem("Unsupported create foreman result."),
        };
    }

    [HttpGet("foremen")]
    public async Task<IResult> ListForemen(
        [FromServices] ListForemen listForemen,
        [FromServices] IOrdersCoreAuthorizationService ordersAuthorization,
        CancellationToken ct)
    {
        var coordinator = await ResolveCoordinator(ordersAuthorization, ct);
        if (coordinator is null)
            return ApiErrorRules.ApiForbidden();

        var result = await listForemen.Handle(coordinator.TenantAccountId, ct);

        return Results.Ok(result.Select(x => new
        {
            foremanId = x.ForemanId,
            firstName = x.FirstName,
            lastName = x.LastName,
            phone = x.Phone,
            fullName = $"{x.FirstName} {x.LastName}",
        }));
    }

    [HttpGet("foremen/availability")]
    public async Task<IResult> GetForemenAvailability(
        string date,
        [FromServices] GetForemenAvailability availability,
        [FromServices] IOrdersCoreAuthorizationService ordersAuthorization,
        CancellationToken ct)
    {
        var coordinator = await ResolveCoordinator(ordersAuthorization, ct);
        if (coordinator is null)
            return ApiErrorRules.ApiForbidden();

        if (!ApiParsingRules.TryParseDate(date, out var parsedDate))
            return ApiErrorRules.ApiBadRequest("INVALID_DATE", [new ApiFieldError("date", "Expected format: yyyy-MM-dd.")]);

        var result = await availability.Handle(coordinator.TenantAccountId, parsedDate, ct);

        return Results.Ok(result.Select(x => new
        {
            foremanId = x.ForemanId,
            fullName = x.FullName,
            selectable = x.Selectable,
        }));
    }

    private static IReadOnlyList<ApiFieldError> ValidateCreateForemanRequest(CreateForemanRequest request)
    {
        var errors = new List<(string Field, string Message)>();
        CommonInputValidation.AddRequiredText(errors, "firstName", request.FirstName, CommonInputValidation.PersonNameMaxLength);
        CommonInputValidation.AddRequiredText(errors, "lastName", request.LastName, CommonInputValidation.PersonNameMaxLength);
        CommonInputValidation.AddPhone(errors, "phone", request.Phone);
        return errors.Select(x => new ApiFieldError(x.Field, x.Message)).ToList();
    }

    private async Task<OrdersActorContext?> ResolveCoordinator(
        IOrdersCoreAuthorizationService ordersAuthorization,
        CancellationToken ct)
    {
        var actor = await ordersAuthorization.ResolveActor(ApiCallerContext.GetAccountId(User), ct);
        return actor?.Role == OrdersRole.Koordynator ? actor : null;
    }
}
