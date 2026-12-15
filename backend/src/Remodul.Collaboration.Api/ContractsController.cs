using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Remodul.Collaboration.Api.Contracts;
using Remodul.Collaboration.Api.Support;
using Remodul.Collaboration.Application.Contracts;
using Remodul.Collaboration.Domain;

namespace Remodul.Collaboration.Api;

[ApiController]
[Authorize(Policy = "CompanyOnly")]
[Route("api/contracts")]
public sealed class ContractsController : ControllerBase
{
    [HttpPost("{contractId:guid}/send")]
    public async Task<IResult> Send(
        Guid contractId,
        [FromServices] SendContractDraft sendContractDraft,
        CancellationToken ct)
    {
        var callerAccountId = ApiCallerContext.GetAccountId(User);
        var callerRole = ApiCallerContext.GetPartyRole(User);

        var result = await sendContractDraft.Handle(new SendContractDraftCommand(callerAccountId, callerRole, contractId), ct);

        return result switch
        {
            SendContractDraftResult.Success => Results.NoContent(),
            SendContractDraftResult.ContractNotFound => Results.NotFound(new { code = "CONTRACT_NOT_FOUND" }),
            SendContractDraftResult.PartnershipNotFound => Results.NotFound(new { code = "PARTNERSHIP_NOT_FOUND" }),
            SendContractDraftResult.PartnershipArchived => Results.Json(new { code = "OP_BLOCKED_BY_ARCHIVED_PARTNERSHIP" }, statusCode: StatusCodes.Status409Conflict),
            SendContractDraftResult.NotAuthorized => Results.Json(new { code = "NOT_AUTHORIZED" }, statusCode: StatusCodes.Status403Forbidden),
            SendContractDraftResult.SendNotAllowed => Results.Json(new { code = "CONTRACT_SEND_NOT_ALLOWED" }, statusCode: StatusCodes.Status403Forbidden),
            SendContractDraftResult.InvalidRequest => Results.BadRequest(new { code = "INVALID_REQUEST" }),
            _ => Results.Problem("Unsupported send contract result."),
        };
    }

    [HttpPost("{contractId:guid}/accept")]
    public async Task<IResult> Accept(
        Guid contractId,
        [FromServices] AcceptContract acceptContract,
        CancellationToken ct)
    {
        var callerAccountId = ApiCallerContext.GetAccountId(User);
        var callerRole = ApiCallerContext.GetPartyRole(User);

        var result = await acceptContract.Handle(new AcceptContractCommand(callerAccountId, callerRole, contractId), ct);

        return result switch
        {
            AcceptContractResult.Success => Results.NoContent(),
            AcceptContractResult.ContractNotFound => Results.NotFound(new { code = "CONTRACT_NOT_FOUND" }),
            AcceptContractResult.PartnershipNotFound => Results.NotFound(new { code = "PARTNERSHIP_NOT_FOUND" }),
            AcceptContractResult.PartnershipArchived => Results.Json(new { code = "OP_BLOCKED_BY_ARCHIVED_PARTNERSHIP" }, statusCode: StatusCodes.Status409Conflict),
            AcceptContractResult.NotAuthorized => Results.Json(new { code = "NOT_AUTHORIZED" }, statusCode: StatusCodes.Status403Forbidden),
            AcceptContractResult.AcceptNotAllowed => Results.Json(new { code = "CONTRACT_ACCEPT_NOT_ALLOWED" }, statusCode: StatusCodes.Status403Forbidden),
            AcceptContractResult.InvalidRequest => Results.BadRequest(new { code = "INVALID_REQUEST" }),
            _ => Results.Problem("Unsupported accept contract result."),
        };
    }

    [HttpPost("{contractId:guid}/request-renegotiation")]
    public async Task<IResult> RequestRenegotiation(
        Guid contractId,
        RequestRenegotiationRequest request,
        [FromServices] RequestContractRenegotiation renegotiate,
        CancellationToken ct)
    {
        var callerAccountId = ApiCallerContext.GetAccountId(User);
        var callerRole = ApiCallerContext.GetPartyRole(User);

        TimeOnly? arrivalFrom = null;
        if (request.ArrivalFrom is not null)
        {
            if (!ApiParsingRules.TryParseTime(request.ArrivalFrom, out var parsed))
                return ApiErrorRules.ApiBadRequest("INVALID_TIME", [new ApiFieldError("arrivalFrom", "Expected format: HH:mm.")]);
            arrivalFrom = parsed;
        }

        TimeOnly? arrivalTo = null;
        if (request.ArrivalTo is not null)
        {
            if (!ApiParsingRules.TryParseTime(request.ArrivalTo, out var parsed))
                return ApiErrorRules.ApiBadRequest("INVALID_TIME", [new ApiFieldError("arrivalTo", "Expected format: HH:mm.")]);
            arrivalTo = parsed;
        }

        var validationErrors = ValidateRenegotiationRequest(request, arrivalFrom, arrivalTo);
        if (validationErrors.Count > 0)
            return ApiErrorRules.ApiBadRequest("INVALID_REQUEST", validationErrors);

        var result = await renegotiate.Handle(new RequestContractRenegotiationCommand(
            CallerAccountId: callerAccountId,
            CallerRole: callerRole,
            ContractId: contractId,
            TemplateDayOfWeek: request.TemplateDayOfWeek,
            ArrivalFrom: arrivalFrom,
            ArrivalTo: arrivalTo,
            LeadTimeDays: request.LeadTimeDays), ct);

        return result switch
        {
            RequestContractRenegotiationResult.Success => Results.NoContent(),
            RequestContractRenegotiationResult.ContractNotFound => Results.NotFound(new { code = "CONTRACT_NOT_FOUND" }),
            RequestContractRenegotiationResult.PartnershipNotFound => Results.NotFound(new { code = "PARTNERSHIP_NOT_FOUND" }),
            RequestContractRenegotiationResult.PartnershipArchived => Results.Json(new { code = "OP_BLOCKED_BY_ARCHIVED_PARTNERSHIP" }, statusCode: StatusCodes.Status409Conflict),
            RequestContractRenegotiationResult.NotAuthorized => Results.Json(new { code = "NOT_AUTHORIZED" }, statusCode: StatusCodes.Status403Forbidden),
            RequestContractRenegotiationResult.InvalidStatus => Results.Json(new { code = "CONTRACT_STATUS_INVALID" }, statusCode: StatusCodes.Status409Conflict),
            RequestContractRenegotiationResult.InvalidRequest => Results.BadRequest(new { code = "INVALID_REQUEST" }),
            _ => Results.Problem("Unsupported renegotiate contract result."),
        };
    }

    [HttpPost("{contractId:guid}/close")]
    public async Task<IResult> Close(
        Guid contractId,
        [FromServices] CloseContract closeContract,
        CancellationToken ct)
    {
        var callerAccountId = ApiCallerContext.GetAccountId(User);
        var callerRole = ApiCallerContext.GetPartyRole(User);

        var result = await closeContract.Handle(new CloseContractCommand(callerAccountId, callerRole, contractId), ct);

        return result switch
        {
            CloseContractResult.Success => Results.NoContent(),
            CloseContractResult.ContractNotFound => Results.NotFound(new { code = "CONTRACT_NOT_FOUND" }),
            CloseContractResult.PartnershipNotFound => Results.NotFound(new { code = "PARTNERSHIP_NOT_FOUND" }),
            CloseContractResult.PartnershipArchived => Results.Json(new { code = "OP_BLOCKED_BY_ARCHIVED_PARTNERSHIP" }, statusCode: StatusCodes.Status409Conflict),
            CloseContractResult.NotAuthorized => Results.Json(new { code = "NOT_AUTHORIZED" }, statusCode: StatusCodes.Status403Forbidden),
            CloseContractResult.InvalidStatus => Results.Json(new { code = "CONTRACT_STATUS_INVALID" }, statusCode: StatusCodes.Status409Conflict),
            CloseContractResult.InvalidRequest => Results.BadRequest(new { code = "INVALID_REQUEST" }),
            _ => Results.Problem("Unsupported close contract result."),
        };
    }

    [HttpPost("{contractId:guid}/reject-renegotiation")]
    public async Task<IResult> RejectRenegotiation(
        Guid contractId,
        [FromServices] RejectContractRenegotiation rejectContractRenegotiation,
        CancellationToken ct)
    {
        var callerAccountId = ApiCallerContext.GetAccountId(User);
        var callerRole = ApiCallerContext.GetPartyRole(User);

        var result = await rejectContractRenegotiation.Handle(
            new RejectContractRenegotiationCommand(callerAccountId, callerRole, contractId), ct);

        return result switch
        {
            RejectContractRenegotiationResult.Success => Results.NoContent(),
            RejectContractRenegotiationResult.ContractNotFound => Results.NotFound(new { code = "CONTRACT_NOT_FOUND" }),
            RejectContractRenegotiationResult.PartnershipNotFound => Results.NotFound(new { code = "PARTNERSHIP_NOT_FOUND" }),
            RejectContractRenegotiationResult.PartnershipArchived => Results.Json(new { code = "OP_BLOCKED_BY_ARCHIVED_PARTNERSHIP" }, statusCode: StatusCodes.Status409Conflict),
            RejectContractRenegotiationResult.NotAuthorized => Results.Json(new { code = "NOT_AUTHORIZED" }, statusCode: StatusCodes.Status403Forbidden),
            RejectContractRenegotiationResult.RejectNotAllowed => Results.Json(new { code = "CONTRACT_REJECT_RENEGOTIATION_NOT_ALLOWED" }, statusCode: StatusCodes.Status403Forbidden),
            RejectContractRenegotiationResult.InvalidRequest => Results.BadRequest(new { code = "INVALID_REQUEST" }),
            _ => Results.Problem("Unsupported reject renegotiation result."),
        };
    }

    [HttpGet("{contractId:guid}")]
    public async Task<IResult> Get(
        Guid contractId,
        [FromServices] GetContract getContract,
        CancellationToken ct)
    {
        var callerAccountId = ApiCallerContext.GetAccountId(User);
        var callerRole = ApiCallerContext.GetPartyRole(User);

        var result = await getContract.Handle(new GetContractCommand(callerAccountId, callerRole, contractId), ct);

        return result switch
        {
            GetContractResult.Success success => Results.Ok(new
            {
                contractId = success.Response.ContractId,
                partnershipId = success.Response.PartnershipId,
                status = success.Response.Status.ToString(),
                templateDayOfWeek = success.Response.TemplateDayOfWeek,
                arrivalFrom = success.Response.ArrivalFrom.ToString("HH:mm"),
                arrivalTo = success.Response.ArrivalTo.ToString("HH:mm"),
                leadTimeDays = success.Response.LeadTimeDays,
                cancellationFreeDays = success.Response.CancellationFreeDays,
                deviationsRequireJustification = success.Response.DeviationsRequireJustification,
                pendingAcceptanceByRole = success.Response.PendingAcceptanceByRole.ToString(),
                draftOwnerRole = success.Response.DraftOwnerRole?.ToString(),
                hasDraft = success.Response.HasDraft,
                draftTemplateDayOfWeek = success.Response.DraftTemplateDayOfWeek,
                draftArrivalFrom = success.Response.DraftArrivalFrom?.ToString("HH:mm"),
                draftArrivalTo = success.Response.DraftArrivalTo?.ToString("HH:mm"),
                draftLeadTimeDays = success.Response.DraftLeadTimeDays,
            }),
            GetContractResult.ContractNotFound => Results.NotFound(new { code = "CONTRACT_NOT_FOUND" }),
            GetContractResult.PartnershipNotFound => Results.NotFound(new { code = "PARTNERSHIP_NOT_FOUND" }),
            GetContractResult.NotAuthorized => Results.Json(new { code = "NOT_AUTHORIZED" }, statusCode: StatusCodes.Status403Forbidden),
            GetContractResult.InvalidRequest => Results.BadRequest(new { code = "INVALID_REQUEST" }),
            _ => Results.Problem("Unsupported get contract result."),
        };
    }

    [HttpGet("{contractId:guid}/history")]
    public async Task<IResult> History(
        Guid contractId,
        [FromServices] GetContractHistory getHistory,
        CancellationToken ct)
    {
        var callerAccountId = ApiCallerContext.GetAccountId(User);
        var callerRole = ApiCallerContext.GetPartyRole(User);

        var result = await getHistory.Handle(new GetContractHistoryCommand(callerAccountId, callerRole, contractId), ct);

        return result switch
        {
            GetContractHistoryResult.Success success => Results.Ok(success.Entries.Select(x => new
            {
                entryId = x.EntryId,
                occurredAt = x.OccurredAt,
                entryType = x.EntryType.ToString(),
                actorRole = x.ActorRole.ToString(),
                field = x.Field?.ToString(),
                oldValue = x.OldValue,
                newValue = x.NewValue,
            })),
            GetContractHistoryResult.ContractNotFound => Results.NotFound(new { code = "CONTRACT_NOT_FOUND" }),
            GetContractHistoryResult.PartnershipNotFound => Results.NotFound(new { code = "PARTNERSHIP_NOT_FOUND" }),
            GetContractHistoryResult.NotAuthorized => Results.Json(new { code = "NOT_AUTHORIZED" }, statusCode: StatusCodes.Status403Forbidden),
            GetContractHistoryResult.InvalidRequest => Results.BadRequest(new { code = "INVALID_REQUEST" }),
            _ => Results.Problem("Unsupported get contract history result."),
        };
    }

    private static List<ApiFieldError> ValidateRenegotiationRequest(
        RequestRenegotiationRequest request,
        TimeOnly? arrivalFrom,
        TimeOnly? arrivalTo)
    {
        var errors = new List<ApiFieldError>();

        if (request.TemplateDayOfWeek is null &&
            request.ArrivalFrom is null &&
            request.ArrivalTo is null &&
            request.LeadTimeDays is null)
        {
            errors.Add(new ApiFieldError("request", "At least one field must be provided."));
            return errors;
        }

        if (request.TemplateDayOfWeek is < 1 or > 7)
            errors.Add(new ApiFieldError("templateDayOfWeek", "Expected value from 1 to 7."));

        if (request.LeadTimeDays is < DemolitionContract.MinimumLeadTimeDays)
            errors.Add(new ApiFieldError("leadTimeDays", $"Minimum value is {DemolitionContract.MinimumLeadTimeDays}."));

        if (arrivalFrom.HasValue && arrivalTo.HasValue && arrivalFrom.Value >= arrivalTo.Value)
        {
            errors.Add(new ApiFieldError("arrivalFrom", "Must be earlier than arrivalTo."));
            errors.Add(new ApiFieldError("arrivalTo", "Must be later than arrivalFrom."));
        }

        return errors;
    }
}
