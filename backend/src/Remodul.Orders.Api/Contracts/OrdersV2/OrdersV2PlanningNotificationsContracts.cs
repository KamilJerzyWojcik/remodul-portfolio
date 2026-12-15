namespace Remodul.Orders.Api.Contracts.OrdersV2;

public sealed record OrderV2PlanningCalendarItemResponse(
    Guid OrderId,
    string OrderNumber,
    string ExecutionDate,
    string LocationLabel,
    string SpecialistLabel,
    string PartnerLabel,
    string BusinessStatus,
    string CalendarCompletenessStatus);

public sealed record OrderV2CoordinatorPlannerItemResponse(
    Guid OrderId,
    string OrderNumber,
    string ExecutionDate,
    string LocationLabel,
    string? TimeWindowLabel,
    string PlannerBadge,
    string PlannerHint,
    bool IsToday,
    string LaneKind,
    string LaneId,
    string LanePrimaryLabel,
    string LaneSecondaryLabel,
    string? ForemanLabel,
    string? SubcontractorLabel,
    bool SubcontractorAssigned,
    string? CrewStatus);

public sealed record OrderV2CoordinatorCroBoardResponse(
    IReadOnlyList<OrderV2CoordinatorCroItemResponse> Rows,
    OrderV2CoordinatorCroSummaryResponse Summary);

public sealed record OrderV2CoordinatorCroItemResponse(
    Guid OrderId,
    string OrderNumber,
    string ExecutionDate,
    string LocationLabel,
    string Status,
    string? QuantityKg);

public sealed record OrderV2CoordinatorCroSummaryResponse(string TotalKg);
