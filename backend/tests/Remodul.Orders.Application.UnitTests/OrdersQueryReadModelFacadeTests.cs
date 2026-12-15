using Remodul.Orders.Application.ReadModels;

namespace Remodul.Orders.Application.UnitTests;

public sealed class OrdersQueryReadModelFacadeTests
{
    [Theory]
    [InlineData(false, "AwaitingModernizationProtocol")]
    [InlineData(true, "Complete")]
    public void Planning_calendar_invoice_stage_completeness_follows_modernization_protocol_approval(
        bool modernizationProtocolApproved,
        string expectedStatus)
    {
        var item = OrdersQueryReadModelFacade.MapPlanningCalendarItems(
        [
            new OrderPlanningCalendarSourceRow(
                Guid.NewGuid(),
                "ZLV2-INVOICE",
                "2026-03-31",
                "Warszawa",
                "Specjalista",
                "Partner",
                "WystawianieFaktury",
                SpecialistDataComplete: true,
                EstimatedAmount: "2500",
                ModernizationProtocolApproved: modernizationProtocolApproved,
                WarehouseObjectsRequired: false,
                WarehouseObjectsSatisfied: true,
                CoordinatorInputsSatisfied: true,
                DelegationActive: false,
                SubcontractorCrewSatisfied: false)
        ]).Single();

        Assert.Equal(expectedStatus, item.CalendarCompletenessStatus);
    }

    [Theory]
    [InlineData(false, false, "AwaitingWorkDocumentationSeal")]
    [InlineData(true, false, "AwaitingModernizationProtocol")]
    [InlineData(true, true, "Complete")]
    public void Planning_calendar_execution_stage_completeness_follows_work_documentation_and_modernization_protocol(
        bool workDocumentationReadyForSealing,
        bool modernizationProtocolApproved,
        string expectedStatus)
    {
        var item = OrdersQueryReadModelFacade.MapPlanningCalendarItems(
        [
            new OrderPlanningCalendarSourceRow(
                Guid.NewGuid(),
                "ZLV2-EXECUTION",
                "2026-03-31",
                "Warszawa",
                "Specjalista",
                "Partner",
                "WRealizacji",
                SpecialistDataComplete: true,
                EstimatedAmount: "2500",
                ModernizationProtocolApproved: modernizationProtocolApproved,
                WorkDocumentationReadyForSealing: workDocumentationReadyForSealing,
                WarehouseObjectsRequired: false,
                WarehouseObjectsSatisfied: true,
                CoordinatorInputsSatisfied: true,
                DelegationActive: false,
                SubcontractorCrewSatisfied: false)
        ]).Single();

        Assert.Equal(expectedStatus, item.CalendarCompletenessStatus);
    }

    [Fact]
    public void Planning_calendar_treats_missing_client_warehouse_objects_as_missing_details()
    {
        var item = OrdersQueryReadModelFacade.MapPlanningCalendarItems(
        [
            new OrderPlanningCalendarSourceRow(
                Guid.NewGuid(),
                "ZLV2-1",
                "2026-03-31",
                "Warszawa",
                "Specjalista",
                "Partner",
                "DoUzupelnienia",
                SpecialistDataComplete: true,
                EstimatedAmount: "",
                ModernizationProtocolApproved: false,
                WarehouseObjectsRequired: true,
                WarehouseObjectsSatisfied: false,
                CoordinatorInputsSatisfied: false,
                DelegationActive: false,
                SubcontractorCrewSatisfied: false)
        ]).Single();

        Assert.Equal("MissingDetails", item.CalendarCompletenessStatus);
    }

    [Fact]
    public void Coordinator_planner_uses_stage2_state_for_badge_and_hint()
    {
        var item = OrdersQueryReadModelFacade.MapCoordinatorPlannerItems(
            [
                new OrderCoordinatorPlannerSourceRow(
                    Guid.NewGuid(),
                    "ZLV2-2",
                    "2026-03-31",
                    "Warszawa",
                    "Specjalista",
                    "Partner",
                    "DoUzupelnienia",
                    SpecialistDataComplete: true,
                    EstimatedAmount: "2100",
                    ModernizationProtocolApproved: false,
                    WorkDocumentationReadyForSealing: false,
                    SealedWorkDocumentationCreated: false,
                    WarehouseObjectsRequired: false,
                    WarehouseObjectsSatisfied: true,
                    CoordinatorInputsSatisfied: true,
                    DelegationActive: true,
                    SubcontractorCrewSatisfied: false,
                    ForemanWorkerId: null,
                    LaneId: "lane-unassigned",
                    LanePrimaryLabel: "Nieprzypisane",
                    LaneSecondaryLabel: "Bez obsady",
                    ForemanLabel: null,
                    SubcontractorLabel: "Partner Crew",
                    CrewStatus: "Pending")
            ],
            new DateOnly(2026, 3, 31)).Single();

        Assert.Equal("MissingEstimate", item.PlannerBadge);
        Assert.Equal("Czeka na ekipe podwykonawcy", item.PlannerHint);
    }
}
