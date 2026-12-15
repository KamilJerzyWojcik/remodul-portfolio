namespace Remodul.Collaboration.Infrastructure;

public sealed class PartnershipEntity
{
    public Guid Id { get; set; }
    public Guid ClientAccountId { get; set; }
    public Guid ContractorAccountId { get; set; }
    public bool IsArchived { get; set; }
}

