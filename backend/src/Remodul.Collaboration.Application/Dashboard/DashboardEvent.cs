namespace Remodul.Collaboration.Application.Dashboard;

public enum DashboardEventType
{
    ContractNeedsAcceptance = 1,
    ContractAccepted = 2,
    ContractRenegotiationRequested = 3,
    OrderSent = 4,
    OrderDeviationSent = 5,
    OrderProposalMade = 6,
    OrderProposalAccepted = 7,
    OrderProposalRejected = 8,
    OrderForemanAssigned = 9,
    OrderForemanReassigned = 10,
    OrderConfirmed = 11,
    OrderRejected = 12,
    OrderCancelled = 13,
    OrderCompleted = 14,
    ContractRenegotiationRejected = 15,
}

public sealed record DashboardEvent(
    Guid EventId,
    Guid AccountId,
    DateTimeOffset OccurredAt,
    DashboardEventType EventType,
    string PayloadJson);
