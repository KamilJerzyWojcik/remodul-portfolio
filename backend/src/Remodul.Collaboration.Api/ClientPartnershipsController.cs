using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Remodul.Collaboration.Api.Contracts;
using Remodul.Collaboration.Api.Support;
using Remodul.Collaboration.Application.Contracts;
using Remodul.Collaboration.Application.Partnerships;
using Remodul.Collaboration.Domain;

namespace Remodul.Collaboration.Api;

[ApiController]
[Authorize(Policy = "ClientOnly")]
[Route("api/client")]
public sealed class ClientPartnershipsController : ControllerBase
{
    [HttpGet("partnerships")]
    public async Task<IResult> ListPartnerships(
        [FromServices] ListClientPartnerships listPartnerships,
        CancellationToken ct)
    {
        if (!ApiCallerContext.IsTenantOwner(User))
            return ApiErrorRules.ApiForbidden();

        var clientAccountId = ApiCallerContext.GetAccountId(User);
        var partnerships = await listPartnerships.Handle(clientAccountId, ct);

        return Results.Ok(partnerships.Select(p =>
        {
            var (allowed, reasons) = PartnershipContractBlockerRules.EvaluatePartnershipContractBlockers(p.IsArchived, p.Contract?.Status);

            return new
            {
                partnershipId = p.PartnershipId,
                contractorAccountId = p.ContractorAccountId,
                contractorCompanyName = p.ContractorCompanyName,
                isArchived = p.IsArchived,
                contract = p.Contract is null ? null : new
                {
                    contractId = p.Contract.ContractId,
                    status = p.Contract.Status.ToString(),
                    pendingAcceptanceByRole = p.Contract.PendingAcceptanceByRole.ToString(),
                },
                orderCreationAllowed = allowed,
                orderCreationBlockReasons = reasons,
            };
        }));
    }

    [HttpPost("partnerships/{partnershipId:guid}/contracts/demolition")]
    public async Task<IResult> CreateDemolitionContract(
        Guid partnershipId,
        CreateDemolitionContractRequest request,
        [FromServices] CreateDemolitionContract createContract,
        CancellationToken ct)
    {
        if (!ApiCallerContext.IsTenantOwner(User))
            return ApiErrorRules.ApiForbidden();

        var validationErrors = ValidateContractTerms(
            request.TemplateDayOfWeek,
            request.ArrivalFrom,
            request.ArrivalTo,
            request.LeadTimeDays);
        if (validationErrors.Count > 0)
            return ApiErrorRules.ApiBadRequest("INVALID_REQUEST", validationErrors);

        if (!ApiParsingRules.TryParseTime(request.ArrivalFrom, out var arrivalFrom))
            return ApiErrorRules.ApiBadRequest("INVALID_TIME", [new ApiFieldError("arrivalFrom", "Expected format: HH:mm.")]);

        if (!ApiParsingRules.TryParseTime(request.ArrivalTo, out var arrivalTo))
            return ApiErrorRules.ApiBadRequest("INVALID_TIME", [new ApiFieldError("arrivalTo", "Expected format: HH:mm.")]);

        var clientAccountId = ApiCallerContext.GetAccountId(User);

        var result = await createContract.Handle(new CreateDemolitionContractCommand(
            ClientAccountId: clientAccountId,
            PartnershipId: partnershipId,
            TemplateDayOfWeek: request.TemplateDayOfWeek,
            ArrivalFrom: arrivalFrom,
            ArrivalTo: arrivalTo,
            LeadTimeDays: request.LeadTimeDays), ct);

        return result switch
        {
            CreateDemolitionContractResult.Success success => Results.Ok(new
            {
                contractId = success.Response.ContractId,
                status = success.Response.Status.ToString(),
                pendingAcceptanceByRole = success.Response.PendingAcceptanceByRole.ToString(),
            }),
            CreateDemolitionContractResult.ContractAlreadyExists => Results.Json(new { code = "CONTRACT_ALREADY_EXISTS" }, statusCode: StatusCodes.Status409Conflict),
            CreateDemolitionContractResult.PartnershipNotFound => Results.NotFound(new { code = "PARTNERSHIP_NOT_FOUND" }),
            CreateDemolitionContractResult.PartnershipArchived => Results.Json(new { code = "OP_BLOCKED_BY_ARCHIVED_PARTNERSHIP" }, statusCode: StatusCodes.Status409Conflict),
            CreateDemolitionContractResult.NotAuthorized => Results.Json(new { code = "NOT_AUTHORIZED" }, statusCode: StatusCodes.Status403Forbidden),
            CreateDemolitionContractResult.InvalidRequest => Results.BadRequest(new { code = "INVALID_REQUEST" }),
            _ => Results.Problem("Unsupported create contract result."),
        };
    }

    private static List<ApiFieldError> ValidateContractTerms(
        int templateDayOfWeek,
        string arrivalFrom,
        string arrivalTo,
        int leadTimeDays)
    {
        var errors = new List<ApiFieldError>();

        if (templateDayOfWeek is < 1 or > 7)
            errors.Add(new ApiFieldError("templateDayOfWeek", "Expected value from 1 to 7."));

        if (leadTimeDays < DemolitionContract.MinimumLeadTimeDays)
            errors.Add(new ApiFieldError("leadTimeDays", $"Minimum value is {DemolitionContract.MinimumLeadTimeDays}."));

        if (ApiParsingRules.TryParseTime(arrivalFrom, out var parsedFrom) &&
            ApiParsingRules.TryParseTime(arrivalTo, out var parsedTo) &&
            parsedFrom >= parsedTo)
        {
            errors.Add(new ApiFieldError("arrivalFrom", "Must be earlier than arrivalTo."));
            errors.Add(new ApiFieldError("arrivalTo", "Must be later than arrivalFrom."));
        }

        return errors;
    }
}
