using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Remodul.Collaboration.Api.Support;
using Remodul.Collaboration.Application.Partnerships;
using Remodul.Collaboration.Domain;

namespace Remodul.Collaboration.Api;

[ApiController]
[Authorize(Policy = "ContractorOnly")]
[Route("api/contractor")]
public sealed class ContractorPartnershipsController : ControllerBase
{
    [HttpGet("partnerships")]
    public async Task<IResult> ListPartnerships(
        [FromServices] ListContractorPartnerships listPartnerships,
        CancellationToken ct)
    {
        if (!ApiCallerContext.IsTenantOwner(User))
            return ApiErrorRules.ApiForbidden();

        var contractorAccountId = ApiCallerContext.GetAccountId(User);
        var partnerships = await listPartnerships.Handle(contractorAccountId, ct);

        return Results.Ok(partnerships.Select(p =>
        {
            var (allowed, reasons) = PartnershipContractBlockerRules.EvaluatePartnershipContractBlockers(p.IsArchived, p.Contract?.Status);

            return new
            {
                partnershipId = p.PartnershipId,
                clientAccountId = p.ClientAccountId,
                clientCompanyName = p.ClientCompanyName,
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
}
