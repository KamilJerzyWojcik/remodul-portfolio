namespace Remodul.Collaboration.Api.Contracts;

public sealed record CreatePartnershipRequest(Guid ClientAccountId, Guid ContractorAccountId);
public sealed record CreateDemolitionContractRequest(int TemplateDayOfWeek, string ArrivalFrom, string ArrivalTo, int LeadTimeDays);
public sealed record RequestRenegotiationRequest(int? TemplateDayOfWeek, string? ArrivalFrom, string? ArrivalTo, int? LeadTimeDays);
