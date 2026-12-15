using Remodul.Collaboration.Application.Ports;
using Remodul.Collaboration.Domain;

namespace Remodul.Collaboration.Application.Contracts;

public sealed record CreateDemolitionContractCommand(
    Guid ClientAccountId,
    Guid PartnershipId,
    int TemplateDayOfWeek,
    TimeOnly ArrivalFrom,
    TimeOnly ArrivalTo,
    int LeadTimeDays);

public abstract record CreateDemolitionContractResult
{
    private CreateDemolitionContractResult() { }

    public sealed record Success(CreateDemolitionContractResponse Response) : CreateDemolitionContractResult;
    public sealed record ContractAlreadyExists : CreateDemolitionContractResult;
    public sealed record PartnershipNotFound : CreateDemolitionContractResult;
    public sealed record PartnershipArchived : CreateDemolitionContractResult;
    public sealed record NotAuthorized : CreateDemolitionContractResult;
    public sealed record InvalidRequest : CreateDemolitionContractResult;
}

public sealed record CreateDemolitionContractResponse(Guid ContractId, ContractStatus Status, PartyRole PendingAcceptanceByRole);

public sealed class CreateDemolitionContract(
    IPartnershipRepository partnerships,
    IContractRepository contracts,
    IContractHistoryRepository history,
    TimeProvider timeProvider)
{
    private readonly IPartnershipRepository _partnerships = partnerships;
    private readonly IContractRepository _contracts = contracts;
    private readonly IContractHistoryRepository _history = history;
    private readonly TimeProvider _timeProvider = timeProvider;

    public async Task<CreateDemolitionContractResult> Handle(CreateDemolitionContractCommand command, CancellationToken cancellationToken)
    {
        if (command.ClientAccountId == Guid.Empty || command.PartnershipId == Guid.Empty)
            return new CreateDemolitionContractResult.InvalidRequest();

        if (command.TemplateDayOfWeek is < 1 or > 7)
            return new CreateDemolitionContractResult.InvalidRequest();

        if (command.ArrivalFrom >= command.ArrivalTo)
            return new CreateDemolitionContractResult.InvalidRequest();

        if (command.LeadTimeDays < DemolitionContract.MinimumLeadTimeDays)
            return new CreateDemolitionContractResult.InvalidRequest();

        var partnership = await _partnerships.GetById(command.PartnershipId, cancellationToken);
        if (partnership is null)
            return new CreateDemolitionContractResult.PartnershipNotFound();

        if (partnership.IsArchived)
            return new CreateDemolitionContractResult.PartnershipArchived();

        if (partnership.ClientAccountId != command.ClientAccountId)
            return new CreateDemolitionContractResult.NotAuthorized();

        var existing = await _contracts.GetByPartnershipId(command.PartnershipId, cancellationToken);
        if (existing is not null)
        {
            if (existing.Status != ContractStatus.Closed)
                return new CreateDemolitionContractResult.ContractAlreadyExists();

            existing.RestartAsDraft(
                actorRole: PartyRole.Client,
                templateDayOfWeek: command.TemplateDayOfWeek,
                arrivalFrom: command.ArrivalFrom,
                arrivalTo: command.ArrivalTo,
                leadTimeDays: command.LeadTimeDays);

            await _contracts.Update(existing, cancellationToken);

            var restartedAt = _timeProvider.GetUtcNow();
            await _history.AddMany(
                [
                    new ContractHistoryEntry(
                        EntryId: Guid.NewGuid(),
                        ContractId: existing.Id,
                        OccurredAt: restartedAt,
                        EntryType: ContractHistoryEntryType.ContractCreated,
                        ActorRole: PartyRole.Client,
                        Field: null,
                        OldValue: null,
                        NewValue: null),
                ],
                cancellationToken);

            return new CreateDemolitionContractResult.Success(
                new CreateDemolitionContractResponse(existing.Id, existing.Status, existing.PendingAcceptanceByRole));
        }

        var contract = DemolitionContract.Create(
            id: Guid.NewGuid(),
            partnershipId: command.PartnershipId,
            templateDayOfWeek: command.TemplateDayOfWeek,
            arrivalFrom: command.ArrivalFrom,
            arrivalTo: command.ArrivalTo,
            leadTimeDays: command.LeadTimeDays);

        await _contracts.Add(contract, cancellationToken);

        var now = _timeProvider.GetUtcNow();

        await _history.AddMany(
            [
                new ContractHistoryEntry(
                    EntryId: Guid.NewGuid(),
                    ContractId: contract.Id,
                    OccurredAt: now,
                    EntryType: ContractHistoryEntryType.ContractCreated,
                    ActorRole: PartyRole.Client,
                    Field: null,
                    OldValue: null,
                    NewValue: null),
            ],
            cancellationToken);

        return new CreateDemolitionContractResult.Success(
            new CreateDemolitionContractResponse(contract.Id, contract.Status, contract.PendingAcceptanceByRole));
    }
}
