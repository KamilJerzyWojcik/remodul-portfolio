using Remodul.Collaboration.Domain;

namespace Remodul.Collaboration.Infrastructure;

public sealed class ContractEntity
{
    public Guid Id { get; set; }
    public Guid PartnershipId { get; set; }

    public ContractStatus Status { get; set; }
    public int TemplateDayOfWeek { get; set; }
    public TimeOnly ArrivalFrom { get; set; }
    public TimeOnly ArrivalTo { get; set; }
    public int LeadTimeDays { get; set; }
    public int CancellationFreeDays { get; set; }
    public bool DeviationsRequireJustification { get; set; }
    public PartyRole PendingAcceptanceByRole { get; set; }
    public PartyRole? DraftOwnerRole { get; set; }
    public int? DraftTemplateDayOfWeek { get; set; }
    public TimeOnly? DraftArrivalFrom { get; set; }
    public TimeOnly? DraftArrivalTo { get; set; }
    public int? DraftLeadTimeDays { get; set; }
}
