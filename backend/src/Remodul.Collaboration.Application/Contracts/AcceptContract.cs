using System.Text.Json;
using Remodul.Collaboration.Application.Dashboard;
using Remodul.Collaboration.Application.Ports;
using Remodul.Collaboration.Domain;

namespace Remodul.Collaboration.Application.Contracts;

public sealed record AcceptContractCommand(Guid CallerAccountId, PartyRole CallerRole, Guid ContractId);

public abstract record AcceptContractResult
{
    private AcceptContractResult() { }

    public sealed record Success : AcceptContractResult;
    public sealed record ContractNotFound : AcceptContractResult;
    public sealed record PartnershipNotFound : AcceptContractResult;
    public sealed record PartnershipArchived : AcceptContractResult;
    public sealed record NotAuthorized : AcceptContractResult;
    public sealed record AcceptNotAllowed : AcceptContractResult;
    public sealed record InvalidRequest : AcceptContractResult;
}

public sealed class AcceptContract(
    IPartnershipRepository partnerships,
    IContractRepository contracts,
    IContractHistoryRepository history,
    IDashboardEventRepository dashboardEvents,
    TimeProvider timeProvider)
{
    private readonly IPartnershipRepository _partnerships = partnerships;
    private readonly IContractRepository _contracts = contracts;
    private readonly IContractHistoryRepository _history = history;
    private readonly IDashboardEventRepository _dashboardEvents = dashboardEvents;
    private readonly TimeProvider _timeProvider = timeProvider;

    public async Task<AcceptContractResult> Handle(AcceptContractCommand command, CancellationToken cancellationToken)
    {
        if (command.CallerAccountId == Guid.Empty || command.ContractId == Guid.Empty)
            return new AcceptContractResult.InvalidRequest();

        if (command.CallerRole is PartyRole.None)
            return new AcceptContractResult.InvalidRequest();

        var contract = await _contracts.GetById(command.ContractId, cancellationToken);
        if (contract is null)
            return new AcceptContractResult.ContractNotFound();

        var partnership = await _partnerships.GetById(contract.PartnershipId, cancellationToken);
        if (partnership is null)
            return new AcceptContractResult.PartnershipNotFound();

        if (partnership.IsArchived)
            return new AcceptContractResult.PartnershipArchived();

        if (!IsParticipant(partnership, command.CallerAccountId, command.CallerRole))
            return new AcceptContractResult.NotAuthorized();

        if (contract.Status != ContractStatus.Waiting)
            return new AcceptContractResult.AcceptNotAllowed();

        if (contract.PendingAcceptanceByRole != command.CallerRole)
            return new AcceptContractResult.AcceptNotAllowed();

        contract.Accept();
        await _contracts.Update(contract, cancellationToken);

        var now = _timeProvider.GetUtcNow();

        await _history.AddMany(
            [
                new ContractHistoryEntry(
                    EntryId: Guid.NewGuid(),
                    ContractId: contract.Id,
                    OccurredAt: now,
                    EntryType: ContractHistoryEntryType.ContractAccepted,
                    ActorRole: command.CallerRole,
                    Field: null,
                    OldValue: null,
                    NewValue: null),
            ],
            cancellationToken);

        var targetAccountId = command.CallerRole == PartyRole.Client
            ? partnership.ContractorAccountId
            : partnership.ClientAccountId;

        var payload = JsonSerializer.Serialize(new ContractEventPayload(contract.Id));
        await _dashboardEvents.Add(
            new DashboardEvent(
                EventId: Guid.NewGuid(),
                AccountId: targetAccountId,
                OccurredAt: now,
                EventType: DashboardEventType.ContractAccepted,
                PayloadJson: payload),
            cancellationToken);

        return new AcceptContractResult.Success();
    }

    private static bool IsParticipant(Partnership partnership, Guid callerAccountId, PartyRole callerRole)
        => callerRole switch
        {
            PartyRole.Client => partnership.ClientAccountId == callerAccountId,
            PartyRole.Contractor => partnership.ContractorAccountId == callerAccountId,
            _ => false,
        };

    private sealed record ContractEventPayload(Guid ContractId);
}
