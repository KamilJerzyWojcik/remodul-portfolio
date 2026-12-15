using Remodul.Collaboration.Application.Contracts;
using Remodul.Collaboration.Domain;

namespace Remodul.Collaboration.Infrastructure;

public sealed class ContractHistoryEntity
{
    public Guid Id { get; set; }
    public Guid ContractId { get; set; }
    public DateTimeOffset OccurredAt { get; set; }
    public ContractHistoryEntryType EntryType { get; set; }
    public PartyRole ActorRole { get; set; }
    public ContractField? Field { get; set; }
    public string? OldValue { get; set; }
    public string? NewValue { get; set; }
}

