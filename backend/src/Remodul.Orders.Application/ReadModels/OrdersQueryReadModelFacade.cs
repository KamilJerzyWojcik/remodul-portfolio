using Remodul.Orders.Application.Workflow;

namespace Remodul.Orders.Application.ReadModels;

public sealed record OrderHistoryEntryReadModel(
    Guid Id,
    Guid OrderId,
    string EventType,
    string ActorRole,
    DateTimeOffset OccurredAt,
    string? PayloadJson);

public sealed record OrderPlanningCalendarSourceRow(
    Guid OrderId,
    string OrderNumber,
    string ExecutionDate,
    string LocationLabel,
    string SpecialistLabel,
    string PartnerLabel,
    string BusinessStatus,
    bool SpecialistDataComplete,
    string EstimatedAmount,
    bool ModernizationProtocolApproved,
    bool WorkDocumentationReadyForSealing = false,
    bool SealedWorkDocumentationCreated = false,
    bool WarehouseObjectsRequired = false,
    bool WarehouseObjectsSatisfied = true,
    bool CoordinatorInputsSatisfied = false,
    bool DelegationActive = false,
    bool SubcontractorCrewSatisfied = false);

public sealed record OrderPlanningCalendarItemReadModel(
    Guid OrderId,
    string OrderNumber,
    string ExecutionDate,
    string LocationLabel,
    string SpecialistLabel,
    string PartnerLabel,
    string BusinessStatus,
    string CalendarCompletenessStatus,
    bool EstimateProvided,
    bool SubcontractorAssigned,
    bool CrewReady,
    bool ModernizationProtocolApproved);

public sealed record OrderCoordinatorPlannerSourceRow(
    Guid OrderId,
    string OrderNumber,
    string ExecutionDate,
    string LocationLabel,
    string SpecialistLabel,
    string PartnerLabel,
    string BusinessStatus,
    bool SpecialistDataComplete,
    string EstimatedAmount,
    bool ModernizationProtocolApproved,
    bool WorkDocumentationReadyForSealing,
    bool SealedWorkDocumentationCreated,
    bool WarehouseObjectsRequired,
    bool WarehouseObjectsSatisfied,
    bool CoordinatorInputsSatisfied,
    bool DelegationActive,
    bool SubcontractorCrewSatisfied,
    string? ForemanWorkerId,
    string LaneId,
    string LanePrimaryLabel,
    string LaneSecondaryLabel,
    string? ForemanLabel,
    string? SubcontractorLabel,
    string? CrewStatus);

public sealed record OrderCoordinatorPlannerItemReadModel(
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

public static class OrdersQueryReadModelFacade
{
    private const string CompletedPlannerBadge = nameof(PlannerBadge.Completed);

    public static List<OrderHistoryEntryReadModel> MapHistoryItems(IEnumerable<OrderHistoryEntryReadModel> entries)
        => entries
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .ToList();

    public static List<OrderPlanningCalendarItemReadModel> MapPlanningCalendarItems(
        IEnumerable<OrderPlanningCalendarSourceRow> rows)
        => rows.Select(row =>
        {
            var coordinatorStage2 = ComputeCoordinatorStage2Progress(
                row.SpecialistDataComplete,
                row.WarehouseObjectsRequired,
                row.WarehouseObjectsSatisfied,
                row.DelegationActive,
                row.CoordinatorInputsSatisfied,
                row.SubcontractorCrewSatisfied);
            var completenessStatus = ComputeCalendarCompletenessStatus(
                row.BusinessStatus,
                coordinatorStage2.State,
                row.ModernizationProtocolApproved,
                row.WorkDocumentationReadyForSealing);

            return new OrderPlanningCalendarItemReadModel(
                OrderId: row.OrderId,
                OrderNumber: row.OrderNumber,
                ExecutionDate: row.ExecutionDate,
                LocationLabel: string.IsNullOrWhiteSpace(row.LocationLabel) ? "-" : row.LocationLabel,
                SpecialistLabel: string.IsNullOrWhiteSpace(row.SpecialistLabel) ? "Nieprzypisany" : row.SpecialistLabel,
                PartnerLabel: string.IsNullOrWhiteSpace(row.PartnerLabel) ? "-" : row.PartnerLabel,
                BusinessStatus: row.BusinessStatus,
                CalendarCompletenessStatus: completenessStatus,
                EstimateProvided: !string.IsNullOrWhiteSpace(row.EstimatedAmount),
                SubcontractorAssigned: row.DelegationActive,
                CrewReady: coordinatorStage2.Complete,
                ModernizationProtocolApproved: row.ModernizationProtocolApproved);
        }).ToList();

    public static List<OrderCoordinatorPlannerItemReadModel> MapCoordinatorPlannerItems(
        IEnumerable<OrderCoordinatorPlannerSourceRow> rows,
        DateOnly today)
        => rows.Select(row =>
        {
            var laneKind = string.IsNullOrWhiteSpace(row.ForemanWorkerId) ? "unassigned" : "foreman";
            var coordinatorStage2 = ComputeCoordinatorStage2Progress(
                row.SpecialistDataComplete,
                row.WarehouseObjectsRequired,
                row.WarehouseObjectsSatisfied,
                row.DelegationActive,
                row.CoordinatorInputsSatisfied,
                row.SubcontractorCrewSatisfied);
            var plannerBadge = ComputePlannerBadge(row, coordinatorStage2.State);
            var plannerHint = ComputePlannerHint(row, plannerBadge, laneKind);

            return new OrderCoordinatorPlannerItemReadModel(
                OrderId: row.OrderId,
                OrderNumber: row.OrderNumber,
                ExecutionDate: row.ExecutionDate,
                LocationLabel: string.IsNullOrWhiteSpace(row.LocationLabel) ? "-" : row.LocationLabel,
                TimeWindowLabel: null,
                PlannerBadge: plannerBadge,
                PlannerHint: plannerHint,
                IsToday: string.Equals(row.ExecutionDate, today.ToString("yyyy-MM-dd"), StringComparison.Ordinal),
                LaneKind: laneKind,
                LaneId: string.IsNullOrWhiteSpace(row.LaneId)
                    ? (laneKind == "unassigned" ? "lane-unassigned" : row.ForemanWorkerId ?? row.OrderId.ToString("N"))
                    : row.LaneId,
                LanePrimaryLabel: string.IsNullOrWhiteSpace(row.LanePrimaryLabel)
                    ? (laneKind == "unassigned" ? "Nieprzypisane" : row.ForemanLabel ?? "Brygadzista")
                    : row.LanePrimaryLabel,
                LaneSecondaryLabel: string.IsNullOrWhiteSpace(row.LaneSecondaryLabel)
                    ? (laneKind == "unassigned" ? "Bez obsady" : "Wlasna ekipa")
                    : row.LaneSecondaryLabel,
                ForemanLabel: string.IsNullOrWhiteSpace(row.ForemanLabel) ? null : row.ForemanLabel,
                SubcontractorLabel: string.IsNullOrWhiteSpace(row.SubcontractorLabel) ? null : row.SubcontractorLabel,
                SubcontractorAssigned: row.DelegationActive,
                CrewStatus: string.IsNullOrWhiteSpace(row.CrewStatus) ? null : row.CrewStatus);
        }).ToList();

    private static CoordinatorStage2Progress ComputeCoordinatorStage2Progress(
        bool specialistDataComplete,
        bool warehouseObjectsRequired,
        bool warehouseObjectsSatisfied,
        bool delegationActive,
        bool coordinatorInputsSatisfied,
        bool subcontractorCrewSatisfied)
        => CoordinatorStage2ProgressCalculator.Compute(
            specialistDataComplete,
            warehouseObjectsRequired,
            warehouseObjectsSatisfied,
            delegationActive,
            coordinatorInputsSatisfied,
            subcontractorCrewSatisfied);

    private static string ComputeCalendarCompletenessStatus(
        string businessStatus,
        CoordinatorStage2State coordinatorStage2State,
        bool modernizationProtocolApproved,
        bool workDocumentationReadyForSealing)
    {
        if (businessStatus is "FakturaWystawiona" or "Zamkniete")
            return "Invoiced";

        if (coordinatorStage2State is CoordinatorStage2State.WaitingForSpecialistData or CoordinatorStage2State.AwaitingWarehouseObjects)
            return "MissingDetails";

        if (coordinatorStage2State is CoordinatorStage2State.AwaitingEstimateAndCrew or CoordinatorStage2State.AwaitingSubcontractorCrew)
            return "MissingEstimate";

        if (businessStatus == "WRealizacji")
            return workDocumentationReadyForSealing
                ? modernizationProtocolApproved ? "Complete" : "AwaitingModernizationProtocol"
                : "AwaitingWorkDocumentationSeal";

        if (businessStatus == "WystawianieFaktury" && !modernizationProtocolApproved)
            return "AwaitingModernizationProtocol";

        if (businessStatus == "Gotowe72h")
            return "ReadyToStartExecution";

        return "Complete";
    }

    private static string ComputePlannerBadge(OrderCoordinatorPlannerSourceRow row, CoordinatorStage2State coordinatorStage2State)
    {
        if (row.BusinessStatus == "WRealizacji")
            return "WorkDocumentations";

        if (row.BusinessStatus == "Zamkniete")
            return CompletedPlannerBadge;

        if (row.BusinessStatus is "WystawianieFaktury" or "FakturaWystawiona")
            return "Invoices";

        if (coordinatorStage2State is CoordinatorStage2State.WaitingForSpecialistData or CoordinatorStage2State.AwaitingWarehouseObjects)
            return "MissingDetails";

        if (coordinatorStage2State is CoordinatorStage2State.AwaitingEstimateAndCrew or CoordinatorStage2State.AwaitingSubcontractorCrew)
            return "MissingEstimate";

        if (row.BusinessStatus == "Gotowe72h")
            return "ReadyToStartExecution";

        return "Complete";
    }

    private static string ComputePlannerHint(
        OrderCoordinatorPlannerSourceRow row,
        string plannerBadge,
        string laneKind)
    {
        return plannerBadge switch
        {
            "WorkDocumentations" when row.WorkDocumentationReadyForSealing => "Gotowe do zakonczenia realizacji",
            "WorkDocumentations" => "Domknij dokumentacje prac",
            CompletedPlannerBadge => "Zakonczone",
            "Invoices" when row.BusinessStatus == "FakturaWystawiona" => "Oczekuje na platnosc",
            "Invoices" when !row.ModernizationProtocolApproved => "Czeka na zatwierdzony protokol modernizacji",
            "Invoices" => "Gotowe do faktury",
            "MissingDetails" => "Brak szczegolow",
            "MissingEstimate" when string.IsNullOrWhiteSpace(row.EstimatedAmount) => "Brak wyceny",
            "MissingEstimate" when row.DelegationActive => "Czeka na ekipe podwykonawcy",
            "MissingEstimate" => "Bez potwierdzonej obsady",
            "ReadyToStartExecution" => "Do uruchomienia realizacji",
            _ when laneKind == "unassigned" && !string.IsNullOrWhiteSpace(row.LaneSecondaryLabel) => row.LaneSecondaryLabel,
            _ => "Gotowe do realizacji",
        };
    }

    private enum PlannerBadge
    {
        Completed,
    }
}
