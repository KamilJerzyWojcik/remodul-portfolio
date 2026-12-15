using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Remodul.Collaboration.Api.Contracts;
using Remodul.Collaboration.Application.Admin;
using Remodul.Collaboration.Application.Partnerships;

namespace Remodul.Collaboration.Api;

[ApiController]
[Authorize(Policy = "AdminOnly")]
[Route("api/admin/partnerships")]
public sealed class AdminPartnershipsController : ControllerBase
{
    [HttpPost]
    public async Task<IResult> CreatePartnership(
        CreatePartnershipRequest request,
        [FromServices] CreatePartnership createPartnership,
        CancellationToken ct)
    {
        var result = await createPartnership.Handle(
            new CreatePartnershipCommand(request.ClientAccountId, request.ContractorAccountId),
            ct);

        return result switch
        {
            CreatePartnershipResult.Success success => Results.Ok(new { partnershipId = success.Response.PartnershipId }),
            CreatePartnershipResult.PairAlreadyExists => Results.Json(new { code = "PARTNERSHIP_ALREADY_EXISTS" }, statusCode: StatusCodes.Status409Conflict),
            CreatePartnershipResult.InvalidRequest => Results.BadRequest(new { code = "INVALID_REQUEST" }),
            CreatePartnershipResult.InvalidRolePair => Results.BadRequest(new { code = "INVALID_PARTNERSHIP_ROLE_PAIR" }),
            _ => Results.Problem("Unsupported create partnership result."),
        };
    }

    [HttpPost("{partnershipId:guid}/archive")]
    public async Task<IResult> ArchivePartnership(
        Guid partnershipId,
        [FromServices] ArchivePartnership archivePartnership,
        CancellationToken ct)
    {
        var result = await archivePartnership.Handle(new ArchivePartnershipCommand(partnershipId), ct);

        return result switch
        {
            ArchivePartnershipResult.Success => Results.NoContent(),
            ArchivePartnershipResult.PartnershipNotFound => Results.NotFound(new { code = "PARTNERSHIP_NOT_FOUND" }),
            _ => Results.Problem("Unsupported archive partnership result."),
        };
    }

    [HttpPost("{partnershipId:guid}/restore")]
    public async Task<IResult> RestorePartnership(
        Guid partnershipId,
        [FromServices] RestorePartnership restorePartnership,
        CancellationToken ct)
    {
        var result = await restorePartnership.Handle(new RestorePartnershipCommand(partnershipId), ct);

        return result switch
        {
            RestorePartnershipResult.Success => Results.NoContent(),
            RestorePartnershipResult.PartnershipNotFound => Results.NotFound(new { code = "PARTNERSHIP_NOT_FOUND" }),
            _ => Results.Problem("Unsupported restore partnership result."),
        };
    }

    [HttpGet]
    public async Task<IResult> ListPartnerships(
        [FromServices] ListAdminPartnerships listPartnerships,
        CancellationToken ct)
    {
        var partnerships = await listPartnerships.Handle(ct);

        return Results.Ok(partnerships.Select(x => new
        {
            partnershipId = x.PartnershipId,
            clientAccountId = x.ClientAccountId,
            contractorAccountId = x.ContractorAccountId,
            isArchived = x.IsArchived,
            clientCompanyName = x.ClientCompanyName,
            contractorCompanyName = x.ContractorCompanyName,
        }));
    }
}
