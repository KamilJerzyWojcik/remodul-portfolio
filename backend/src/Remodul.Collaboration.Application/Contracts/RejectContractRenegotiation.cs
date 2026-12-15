using System.Text.Json;
using Remodul.Collaboration.Application.Dashboard;
using Remodul.Collaboration.Application.Ports;
using Remodul.Collaboration.Domain;

namespace Remodul.Collaboration.Application.Contracts;

public sealed record RejectContractRenegotiationCommand(Guid CallerAccountId, PartyRole CallerRole, Guid ContractId);

public abstract record RejectContractRenegotiationResult
{
    private RejectContractRenegotiationResult() { }

    public sealed record Success : RejectContractRenegotiationResult;
    public sealed record ContractNotFound : RejectContractRenegotiationResult;
    public sealed record PartnershipNotFound : RejectContractRenegotiationResult;
    public sealed record PartnershipArchived : RejectContractRenegotiationResult;
    public sealed record NotAuthorized : RejectContractRenegotiationResult;
    public sealed record RejectNotAllowed : RejectContractRenegotiationResult;
    public sealed record InvalidRequest : RejectContractRenegotiationResult;
}

public sealed class RejectContractRenegotiation(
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

    public async Task<RejectContractRenegotiationResult> Handle(RejectContractRenegotiationCommand command, CancellationToken cancellationToken)
    {
        if (command.CallerAccountId == Guid.Empty || command.ContractId == Guid.Empty)
            return new RejectContractRenegotiationResult.InvalidRequest();

        if (command.CallerRole is PartyRole.None)
            return new RejectContractRenegotiationResult.InvalidRequest();

        var contract = await _contracts.GetById(command.ContractId, cancellationToken);
        if (contract is null)
            return new RejectContractRenegotiationResult.ContractNotFound();

        var partnership = await _partnerships.GetById(contract.PartnershipId, cancellationToken);
        if (partnership is null)
            return new RejectContractRenegotiationResult.PartnershipNotFound();

        if (partnership.IsArchived)
            return new RejectContractRenegotiationResult.PartnershipArchived();

        if (!IsParticipant(partnership, command.CallerAccountId, command.CallerRole))
            return new RejectContractRenegotiationResult.NotAuthorized();

        if (contract.Status != ContractStatus.Waiting || contract.PendingAcceptanceByRole != command.CallerRole)
            return new RejectContractRenegotiationResult.RejectNotAllowed();

        var hasAcceptanceHistory = (await _history.ListByContractId(contract.Id, cancellationToken))
            .Any(x => x.EntryType == ContractHistoryEntryType.ContractAccepted);

        if (!hasAcceptanceHistory)
            return new RejectContractRenegotiationResult.RejectNotAllowed();

        contract.Accept();
        await _contracts.Update(contract, cancellationToken);

        var now = _timeProvider.GetUtcNow();
        await _history.AddMany(
            [
                new ContractHistoryEntry(
                    EntryId: Guid.NewGuid(),
                    ContractId: contract.Id,
                    OccurredAt: now,
                    EntryType: ContractHistoryEntryType.ContractRenegotiationRejected,
                    ActorRole: command.CallerRole,
                    Field: null,
                    OldValue: null,
                    NewValue: null),
            ],
            cancellationToken);

        var targetAccountId = command.CallerRole == PartyRole.Client
            ? partnership.ContractorAccountId
            : partnership.ClientAccountId;
        var payload = JsonSerializer.Serialize(new ContractEventPayload(contract.Id, command.CallerRole));
        await _dashboardEvents.Add(
            new DashboardEvent(
                EventId: Guid.NewGuid(),
                AccountId: targetAccountId,
                OccurredAt: now,
                EventType: DashboardEventType.ContractRenegotiationRejected,
                PayloadJson: payload),
            cancellationToken);

        return new RejectContractRenegotiationResult.Success();
    }

    private static bool IsParticipant(Partnership partnership, Guid callerAccountId, PartyRole callerRole)
        => callerRole switch
        {
            PartyRole.Client => partnership.ClientAccountId == callerAccountId,
            PartyRole.Contractor => partnership.ContractorAccountId == callerAccountId,
            _ => false,
        };

    private sealed record ContractEventPayload(Guid ContractId, PartyRole RequestedByRole);
}
