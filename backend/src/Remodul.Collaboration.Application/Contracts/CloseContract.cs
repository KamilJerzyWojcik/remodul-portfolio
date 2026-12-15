using Remodul.Collaboration.Application.Ports;
using Remodul.Collaboration.Domain;

namespace Remodul.Collaboration.Application.Contracts;

public sealed record CloseContractCommand(Guid CallerAccountId, PartyRole CallerRole, Guid ContractId);

public abstract record CloseContractResult
{
    private CloseContractResult() { }

    public sealed record Success : CloseContractResult;
    public sealed record ContractNotFound : CloseContractResult;
    public sealed record PartnershipNotFound : CloseContractResult;
    public sealed record PartnershipArchived : CloseContractResult;
    public sealed record NotAuthorized : CloseContractResult;
    public sealed record InvalidStatus : CloseContractResult;
    public sealed record InvalidRequest : CloseContractResult;
}

public sealed class CloseContract(
    IPartnershipRepository partnerships,
    IContractRepository contracts,
    IContractHistoryRepository history,
    TimeProvider timeProvider)
{
    private readonly IPartnershipRepository _partnerships = partnerships;
    private readonly IContractRepository _contracts = contracts;
    private readonly IContractHistoryRepository _history = history;
    private readonly TimeProvider _timeProvider = timeProvider;

    public async Task<CloseContractResult> Handle(CloseContractCommand command, CancellationToken cancellationToken)
    {
        if (command.CallerAccountId == Guid.Empty || command.ContractId == Guid.Empty)
            return new CloseContractResult.InvalidRequest();

        if (command.CallerRole is PartyRole.None)
            return new CloseContractResult.InvalidRequest();

        var contract = await _contracts.GetById(command.ContractId, cancellationToken);
        if (contract is null)
            return new CloseContractResult.ContractNotFound();

        var partnership = await _partnerships.GetById(contract.PartnershipId, cancellationToken);
        if (partnership is null)
            return new CloseContractResult.PartnershipNotFound();

        if (partnership.IsArchived)
            return new CloseContractResult.PartnershipArchived();

        if (!IsParticipant(partnership, command.CallerAccountId, command.CallerRole))
            return new CloseContractResult.NotAuthorized();

        if (contract.Status is not (ContractStatus.Active or ContractStatus.Waiting))
            return new CloseContractResult.InvalidStatus();

        contract.Close();
        await _contracts.Update(contract, cancellationToken);

        var now = _timeProvider.GetUtcNow();
        await _history.AddMany(
            [
                new ContractHistoryEntry(
                    EntryId: Guid.NewGuid(),
                    ContractId: contract.Id,
                    OccurredAt: now,
                    EntryType: ContractHistoryEntryType.ContractClosed,
                    ActorRole: command.CallerRole,
                    Field: null,
                    OldValue: null,
                    NewValue: null),
            ],
            cancellationToken);

        return new CloseContractResult.Success();
    }

    private static bool IsParticipant(Partnership partnership, Guid callerAccountId, PartyRole callerRole)
        => callerRole switch
        {
            PartyRole.Client => partnership.ClientAccountId == callerAccountId,
            PartyRole.Contractor => partnership.ContractorAccountId == callerAccountId,
            _ => false,
        };
}
