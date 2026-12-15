using Remodul.Orders.Application.ReadModels;

namespace Remodul.Orders.Domain.UnitTests;

public sealed class OrdersQueryReadModelFacadeTests
{
    [Fact]
    public void Planning_rows_compute_completeness_and_fallback_labels()
    {
        var rows = new[]
        {
            new OrderPlanningCalendarSourceRow(
                Guid.NewGuid(),
                "ORD-1",
                "2026-03-20",
                "",
                "",
                "",
                "WRealizacji",
                true,
                "2500",
                false,
                CoordinatorInputsSatisfied: true),
        };

        var mapped = OrdersQueryReadModelFacade.MapPlanningCalendarItems(rows);
        var item = Assert.Single(mapped);

        Assert.Equal("-", item.LocationLabel);
        Assert.Equal("Nieprzypisany", item.SpecialistLabel);
        Assert.Equal("-", item.PartnerLabel);
        Assert.Equal("AwaitingWorkDocumentationSeal", item.CalendarCompletenessStatus);
    }

    [Fact]
    public void History_rows_are_sorted_descending()
    {
        var orderId = Guid.NewGuid();
        var first = new OrderHistoryEntryReadModel(
            Guid.Parse("00000000-0000-0000-0000-000000000001"),
            orderId,
            "First",
            "Specjalista",
            DateTimeOffset.Parse("2026-03-10T10:00:00Z"),
            "{}");
        var second = new OrderHistoryEntryReadModel(
            Guid.Parse("00000000-0000-0000-0000-000000000002"),
            orderId,
            "Second",
            "Specjalista",
            DateTimeOffset.Parse("2026-03-10T11:00:00Z"),
            "{}");

        var mapped = OrdersQueryReadModelFacade.MapHistoryItems([first, second]);

        Assert.Equal("Second", mapped[0].EventType);
        Assert.Equal("First", mapped[1].EventType);
    }
}
