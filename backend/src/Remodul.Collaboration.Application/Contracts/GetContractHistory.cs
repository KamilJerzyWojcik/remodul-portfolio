using Remodul.Collaboration.Application.Ports;
using Remodul.Collaboration.Domain;

namespace Remodul.Collaboration.Application.Contracts;

public sealed record GetContractHistoryCommand(Guid CallerAccountId, PartyRole CallerRole, Guid ContractId);

public abstract record GetContractHistoryResult
{
    private GetContractHistoryResult() { }

    public sealed record Success(IReadOnlyList<ContractHistoryEntry> Entries) : GetContractHistoryResult;
    public sealed record ContractNotFound : GetContractHistoryResult;
    public sealed record PartnershipNotFound : GetContractHistoryResult;
    public sealed record NotAuthorized : GetContractHistoryResult;
    public sealed record InvalidRequest : GetContractHistoryResult;
}

public sealed class GetContractHistory(
    IPartnershipRepository partnerships,
    IContractRepository contracts,
    IContractHistoryRepository history)
{
    private readonly IPartnershipRepository _partnerships = partnerships;
    private readonly IContractRepository _contracts = contracts;
    private readonly IContractHistoryRepository _history = history;

    public async Task<GetContractHistoryResult> Handle(GetContractHistoryCommand command, CancellationToken cancellationToken)
    {
        if (command.CallerAccountId == Guid.Empty || command.ContractId == Guid.Empty)
            return new GetContractHistoryResult.InvalidRequest();

        if (command.CallerRole is PartyRole.None)
            return new GetContractHistoryResult.InvalidRequest();

        var contract = await _contracts.GetById(command.ContractId, cancellationToken);
        if (contract is null)
            return new GetContractHistoryResult.ContractNotFound();

        var partnership = await _partnerships.GetById(contract.PartnershipId, cancellationToken);
        if (partnership is null)
            return new GetContractHistoryResult.PartnershipNotFound();

        if (!IsParticipant(partnership, command.CallerAccountId, command.CallerRole))
            return new GetContractHistoryResult.NotAuthorized();

        var entries = await _history.ListByContractId(command.ContractId, cancellationToken);
        return new GetContractHistoryResult.Success(entries);
    }

    private static bool IsParticipant(Partnership partnership, Guid callerAccountId, PartyRole callerRole)
        => callerRole switch
        {
            PartyRole.Client => partnership.ClientAccountId == callerAccountId,
            PartyRole.Contractor => partnership.ContractorAccountId == callerAccountId,
            _ => false,
        };
}

