using Remodul.Collaboration.Application.Ports;
using Remodul.Collaboration.Domain;

namespace Remodul.Collaboration.Application.Contracts;

public sealed record GetContractCommand(Guid CallerAccountId, PartyRole CallerRole, Guid ContractId);

public abstract record GetContractResult
{
    private GetContractResult() { }

    public sealed record Success(ContractDetails Response) : GetContractResult;
    public sealed record ContractNotFound : GetContractResult;
    public sealed record PartnershipNotFound : GetContractResult;
    public sealed record NotAuthorized : GetContractResult;
    public sealed record InvalidRequest : GetContractResult;
}

public sealed record ContractDetails(
    Guid ContractId,
    Guid PartnershipId,
    ContractStatus Status,
    int TemplateDayOfWeek,
    TimeOnly ArrivalFrom,
    TimeOnly ArrivalTo,
    int LeadTimeDays,
    int CancellationFreeDays,
    bool DeviationsRequireJustification,
    PartyRole PendingAcceptanceByRole,
    PartyRole? DraftOwnerRole,
    bool HasDraft,
    int? DraftTemplateDayOfWeek,
    TimeOnly? DraftArrivalFrom,
    TimeOnly? DraftArrivalTo,
    int? DraftLeadTimeDays);

public sealed class GetContract(
    IPartnershipRepository partnerships,
    IContractRepository contracts)
{
    private readonly IPartnershipRepository _partnerships = partnerships;
    private readonly IContractRepository _contracts = contracts;

    public async Task<GetContractResult> Handle(GetContractCommand command, CancellationToken cancellationToken)
    {
        if (command.CallerAccountId == Guid.Empty || command.ContractId == Guid.Empty)
            return new GetContractResult.InvalidRequest();

        if (command.CallerRole is PartyRole.None)
            return new GetContractResult.InvalidRequest();

        var contract = await _contracts.GetById(command.ContractId, cancellationToken);
        if (contract is null)
            return new GetContractResult.ContractNotFound();

        var partnership = await _partnerships.GetById(contract.PartnershipId, cancellationToken);
        if (partnership is null)
            return new GetContractResult.PartnershipNotFound();

        if (!IsParticipant(partnership, command.CallerAccountId, command.CallerRole))
            return new GetContractResult.NotAuthorized();

        return new GetContractResult.Success(new ContractDetails(
            ContractId: contract.Id,
            PartnershipId: contract.PartnershipId,
            Status: contract.Status,
            TemplateDayOfWeek: contract.TemplateDayOfWeek,
            ArrivalFrom: contract.ArrivalFrom,
            ArrivalTo: contract.ArrivalTo,
            LeadTimeDays: contract.LeadTimeDays,
            CancellationFreeDays: contract.CancellationFreeDays,
            DeviationsRequireJustification: contract.DeviationsRequireJustification,
            PendingAcceptanceByRole: contract.PendingAcceptanceByRole,
            DraftOwnerRole: contract.DraftOwnerRole,
            HasDraft: contract.HasDraft,
            DraftTemplateDayOfWeek: contract.DraftTemplateDayOfWeek,
            DraftArrivalFrom: contract.DraftArrivalFrom,
            DraftArrivalTo: contract.DraftArrivalTo,
            DraftLeadTimeDays: contract.DraftLeadTimeDays));
    }

    private static bool IsParticipant(Partnership partnership, Guid callerAccountId, PartyRole callerRole)
        => callerRole switch
        {
            PartyRole.Client => partnership.ClientAccountId == callerAccountId,
            PartyRole.Contractor => partnership.ContractorAccountId == callerAccountId,
            _ => false,
        };
}
