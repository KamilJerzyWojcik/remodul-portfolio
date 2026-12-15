using Remodul.Orders.Domain.Calendar;

namespace Remodul.Orders.Domain.UnitTests;

public sealed class OrdersCalendarSpecificationTests
{
    public static TheoryData<string, bool, string, bool, string> CompletenessCases =>
        new()
        {
            { "Zamkniete", true, "1000", true, "Invoiced" },
            { "DoUzupelnienia", false, "1000", true, "MissingDetails" },
            { "DoUzupelnienia", true, "", true, "MissingEstimate" },
            { "WRealizacji", true, "1000", false, "AwaitingModernizationProtocol" },
            { "Gotowe72h", true, "1000", true, "ReadyToStartExecution" },
        };

    [Theory]
    [MemberData(nameof(CompletenessCases))]
    public void Calendar_completeness_specification_is_preserved(
        string businessStatus,
        bool specialistTechnicalComplete,
        string estimatedAmount,
        bool modernizationProtocolApproved,
        string expected)
        => Assert.Equal(
            expected,
            OrdersCalendarRules.ComputeCalendarCompletenessStatus(
                businessStatus,
                specialistTechnicalComplete,
                estimatedAmount,
                modernizationProtocolApproved));

    [Fact]
    public void Template_day_matching_specification_is_preserved()
    {
        var monday = new DateOnly(2026, 3, 2);
        var sunday = new DateOnly(2026, 3, 8);

        Assert.True(OrdersCalendarRules.MatchesTemplateDay(monday, 1));
        Assert.True(OrdersCalendarRules.MatchesTemplateDay(sunday, 7));
        Assert.False(OrdersCalendarRules.MatchesTemplateDay(monday, 7));
    }
}
