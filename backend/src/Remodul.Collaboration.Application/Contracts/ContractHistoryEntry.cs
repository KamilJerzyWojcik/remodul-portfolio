using Remodul.Collaboration.Domain;

namespace Remodul.Collaboration.Application.Contracts;

public enum ContractHistoryEntryType
{
    ContractCreated = 1,
    FieldChanged = 2,
    ContractAccepted = 3,
    ContractClosed = 4,
    ContractRenegotiationRejected = 5,
}

public sealed record ContractHistoryEntry(
    Guid EntryId,
    Guid ContractId,
    DateTimeOffset OccurredAt,
    ContractHistoryEntryType EntryType,
    PartyRole ActorRole,
    ContractField? Field,
    string? OldValue,
    string? NewValue);
