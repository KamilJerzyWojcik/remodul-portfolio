using System.Text.Json;
using Remodul.Collaboration.Application.Dashboard;
using Remodul.Collaboration.Application.Ports;
using Remodul.Collaboration.Domain;

namespace Remodul.Collaboration.Application.Contracts;

public sealed record SendContractDraftCommand(Guid CallerAccountId, PartyRole CallerRole, Guid ContractId);

public abstract record SendContractDraftResult
{
    private SendContractDraftResult() { }

    public sealed record Success : SendContractDraftResult;
    public sealed record ContractNotFound : SendContractDraftResult;
    public sealed record PartnershipNotFound : SendContractDraftResult;
    public sealed record PartnershipArchived : SendContractDraftResult;
    public sealed record NotAuthorized : SendContractDraftResult;
    public sealed record SendNotAllowed : SendContractDraftResult;
    public sealed record InvalidRequest : SendContractDraftResult;
}

public sealed class SendContractDraft(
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

    public async Task<SendContractDraftResult> Handle(SendContractDraftCommand command, CancellationToken cancellationToken)
    {
        if (command.CallerAccountId == Guid.Empty || command.ContractId == Guid.Empty)
            return new SendContractDraftResult.InvalidRequest();

        if (command.CallerRole is PartyRole.None)
            return new SendContractDraftResult.InvalidRequest();

        var contract = await _contracts.GetById(command.ContractId, cancellationToken);
        if (contract is null)
            return new SendContractDraftResult.ContractNotFound();

        var partnership = await _partnerships.GetById(contract.PartnershipId, cancellationToken);
        if (partnership is null)
            return new SendContractDraftResult.PartnershipNotFound();

        if (partnership.IsArchived)
            return new SendContractDraftResult.PartnershipArchived();

        if (!IsParticipant(partnership, command.CallerAccountId, command.CallerRole))
            return new SendContractDraftResult.NotAuthorized();

        var statusBeforeSend = contract.Status;

        IReadOnlyList<ContractFieldChange> changes;
        try
        {
            changes = contract.SendDraft(command.CallerRole);
        }
        catch (InvalidOperationException)
        {
            return new SendContractDraftResult.SendNotAllowed();
        }
        catch
        {
            return new SendContractDraftResult.InvalidRequest();
        }

        await _contracts.Update(contract, cancellationToken);

        var now = _timeProvider.GetUtcNow();
        if (changes.Count > 0)
        {
            var entries = changes
                .Select(x => new ContractHistoryEntry(
                    EntryId: Guid.NewGuid(),
                    ContractId: contract.Id,
                    OccurredAt: now,
                    EntryType: ContractHistoryEntryType.FieldChanged,
                    ActorRole: command.CallerRole,
                    Field: x.Field,
                    OldValue: x.OldValue,
                    NewValue: x.NewValue))
                .ToList();

            await _history.AddMany(entries, cancellationToken);
        }

        var hasAcceptedHistory = (await _history.ListByContractId(contract.Id, cancellationToken))
            .Any(x => x.EntryType == ContractHistoryEntryType.ContractAccepted);

        var eventType = hasAcceptedHistory && statusBeforeSend == ContractStatus.Active
            ? DashboardEventType.ContractRenegotiationRequested
            : DashboardEventType.ContractNeedsAcceptance;

        var targetAccountId = command.CallerRole == PartyRole.Client
            ? partnership.ContractorAccountId
            : partnership.ClientAccountId;

        var payload = JsonSerializer.Serialize(new ContractEventPayload(contract.Id, RequestedByRole: command.CallerRole));
        await _dashboardEvents.Add(
            new DashboardEvent(
                EventId: Guid.NewGuid(),
                AccountId: targetAccountId,
                OccurredAt: now,
                EventType: eventType,
                PayloadJson: payload),
            cancellationToken);

        return new SendContractDraftResult.Success();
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
