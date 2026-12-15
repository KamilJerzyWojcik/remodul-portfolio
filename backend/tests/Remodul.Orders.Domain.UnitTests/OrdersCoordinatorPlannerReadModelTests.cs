using Remodul.Orders.Application.ReadModels;

namespace Remodul.Orders.Domain.UnitTests;

public sealed class OrdersCoordinatorPlannerReadModelTests
{
    [Fact]
    public void Planner_rows_map_unassigned_and_foreman_lanes_with_invoice_bucket()
    {
        var today = new DateOnly(2026, 03, 09);
        var rows = new[]
        {
            new OrderCoordinatorPlannerSourceRow(
                Guid.NewGuid(),
                "ORD-UNASSIGNED",
                "2026-03-10",
                "Warszawa",
                "Specjalista A",
                "Partner A",
                "WystawianieFaktury",
                SpecialistDataComplete: true,
                EstimatedAmount: "2500",
                ModernizationProtocolApproved: false,
                WorkDocumentationReadyForSealing: true,
                SealedWorkDocumentationCreated: false,
                WarehouseObjectsRequired: false,
                WarehouseObjectsSatisfied: true,
                CoordinatorInputsSatisfied: true,
                DelegationActive: false,
                SubcontractorCrewSatisfied: false,
                ForemanWorkerId: null,
                LaneId: "Brak przypisania",
                LanePrimaryLabel: "Nieprzypisane",
                LaneSecondaryLabel: "Oczekuje na obsade",
                ForemanLabel: null,
                SubcontractorLabel: "Podwykonawca Alfa",
                CrewStatus: null),
            new OrderCoordinatorPlannerSourceRow(
                Guid.NewGuid(),
                "ORD-FOREMAN",
                "2026-03-09",
                "Gdansk",
                "Specjalista B",
                "Partner B",
                "Gotowe72h",
                SpecialistDataComplete: true,
                EstimatedAmount: "4100",
                ModernizationProtocolApproved: false,
                WorkDocumentationReadyForSealing: true,
                SealedWorkDocumentationCreated: true,
                WarehouseObjectsRequired: false,
                WarehouseObjectsSatisfied: true,
                CoordinatorInputsSatisfied: true,
                DelegationActive: false,
                SubcontractorCrewSatisfied: true,
                ForemanWorkerId: "foreman-1",
                LaneId: "Jan Brygadzista",
                LanePrimaryLabel: "Jan Brygadzista",
                LaneSecondaryLabel: "Wlasna ekipa",
                ForemanLabel: "Jan Brygadzista",
                SubcontractorLabel: null,
                CrewStatus: null),
        };

        var mapped = OrdersQueryReadModelFacade.MapCoordinatorPlannerItems(rows, today);

        Assert.Collection(
            mapped.OrderBy(x => x.OrderNumber),
            first =>
            {
                Assert.Equal("ORD-FOREMAN", first.OrderNumber);
                Assert.Equal("foreman", first.LaneKind);
                Assert.Equal("Jan Brygadzista", first.LanePrimaryLabel);
                Assert.Equal("Wlasna ekipa", first.LaneSecondaryLabel);
                Assert.Equal("ReadyToStartExecution", first.PlannerBadge);
                Assert.True(first.IsToday);
            },
            second =>
            {
                Assert.Equal("ORD-UNASSIGNED", second.OrderNumber);
                Assert.Equal("unassigned", second.LaneKind);
                Assert.Equal("Brak przypisania", second.LaneId);
                Assert.Equal("Nieprzypisane", second.LanePrimaryLabel);
                Assert.Equal("Czeka na zatwierdzony protokol modernizacji", second.PlannerHint);
                Assert.Equal("Invoices", second.PlannerBadge);
            });
    }

    [Fact]
    public void Planner_rows_map_closed_orders_to_completed_bucket_not_invoice_bucket()
    {
        var today = new DateOnly(2026, 05, 13);
        var rows = new[]
        {
            new OrderCoordinatorPlannerSourceRow(
                Guid.NewGuid(),
                "ORD-CLOSED",
                "2026-05-13",
                "Warszawa",
                "Specjalista",
                "Partner",
                "Zamkniete",
                SpecialistDataComplete: true,
                EstimatedAmount: "2500",
                ModernizationProtocolApproved: true,
                WorkDocumentationReadyForSealing: true,
                SealedWorkDocumentationCreated: true,
                WarehouseObjectsRequired: false,
                WarehouseObjectsSatisfied: true,
                CoordinatorInputsSatisfied: true,
                DelegationActive: false,
                SubcontractorCrewSatisfied: true,
                ForemanWorkerId: "foreman-1",
                LaneId: "Jan Brygadzista",
                LanePrimaryLabel: "Jan Brygadzista",
                LaneSecondaryLabel: "Wlasna ekipa",
                ForemanLabel: "Jan Brygadzista",
                SubcontractorLabel: null,
                CrewStatus: "Completed"),
        };

        var mapped = OrdersQueryReadModelFacade.MapCoordinatorPlannerItems(rows, today);

        var closed = Assert.Single(mapped);
        Assert.Equal("Completed", closed.PlannerBadge);
        Assert.Equal("Zakonczone", closed.PlannerHint);
    }
}
