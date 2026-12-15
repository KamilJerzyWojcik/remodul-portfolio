using Remodul.Collaboration.Application.Ports;
using Remodul.Collaboration.Domain;

namespace Remodul.Collaboration.Application.Contracts;

public sealed record RequestContractRenegotiationCommand(
    Guid CallerAccountId,
    PartyRole CallerRole,
    Guid ContractId,
    int? TemplateDayOfWeek,
    TimeOnly? ArrivalFrom,
    TimeOnly? ArrivalTo,
    int? LeadTimeDays);

public abstract record RequestContractRenegotiationResult
{
    private RequestContractRenegotiationResult() { }

    public sealed record Success : RequestContractRenegotiationResult;
    public sealed record ContractNotFound : RequestContractRenegotiationResult;
    public sealed record PartnershipNotFound : RequestContractRenegotiationResult;
    public sealed record PartnershipArchived : RequestContractRenegotiationResult;
    public sealed record NotAuthorized : RequestContractRenegotiationResult;
    public sealed record InvalidStatus : RequestContractRenegotiationResult;
    public sealed record InvalidRequest : RequestContractRenegotiationResult;
}

public sealed class RequestContractRenegotiation(
    IPartnershipRepository partnerships,
    IContractRepository contracts)
{
    private readonly IPartnershipRepository _partnerships = partnerships;
    private readonly IContractRepository _contracts = contracts;

    public async Task<RequestContractRenegotiationResult> Handle(RequestContractRenegotiationCommand command, CancellationToken cancellationToken)
    {
        if (command.CallerAccountId == Guid.Empty || command.ContractId == Guid.Empty)
            return new RequestContractRenegotiationResult.InvalidRequest();

        if (command.CallerRole is PartyRole.None)
            return new RequestContractRenegotiationResult.InvalidRequest();

        if (command.TemplateDayOfWeek is null &&
            command.ArrivalFrom is null &&
            command.ArrivalTo is null &&
            command.LeadTimeDays is null)
            return new RequestContractRenegotiationResult.InvalidRequest();

        var contract = await _contracts.GetById(command.ContractId, cancellationToken);
        if (contract is null)
            return new RequestContractRenegotiationResult.ContractNotFound();

        var partnership = await _partnerships.GetById(contract.PartnershipId, cancellationToken);
        if (partnership is null)
            return new RequestContractRenegotiationResult.PartnershipNotFound();

        if (partnership.IsArchived)
            return new RequestContractRenegotiationResult.PartnershipArchived();

        if (!IsParticipant(partnership, command.CallerAccountId, command.CallerRole))
            return new RequestContractRenegotiationResult.NotAuthorized();

        if (contract.Status is not (ContractStatus.Active or ContractStatus.Waiting or ContractStatus.Draft))
            return new RequestContractRenegotiationResult.InvalidStatus();

        IReadOnlyList<ContractFieldChange> changes;
        try
        {
            changes = contract.SaveDraft(
                draftOwnerRole: command.CallerRole,
                templateDayOfWeek: command.TemplateDayOfWeek,
                arrivalFrom: command.ArrivalFrom,
                arrivalTo: command.ArrivalTo,
                leadTimeDays: command.LeadTimeDays);
        }
        catch (InvalidOperationException)
        {
            return new RequestContractRenegotiationResult.NotAuthorized();
        }
        catch
        {
            return new RequestContractRenegotiationResult.InvalidRequest();
        }

        if (changes.Count == 0)
            return new RequestContractRenegotiationResult.InvalidRequest();

        await _contracts.Update(contract, cancellationToken);

        return new RequestContractRenegotiationResult.Success();
    }

    private static bool IsParticipant(Partnership partnership, Guid callerAccountId, PartyRole callerRole)
        => callerRole switch
        {
            PartyRole.Client => partnership.ClientAccountId == callerAccountId,
            PartyRole.Contractor => partnership.ContractorAccountId == callerAccountId,
            _ => false,
        };
}
