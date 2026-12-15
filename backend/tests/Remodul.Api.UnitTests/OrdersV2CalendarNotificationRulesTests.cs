namespace Remodul.Api.UnitTests;

public sealed class OrdersV2CalendarNotificationRulesTests
{
    [Theory]
    [InlineData("Zamkniete", true, "1000", true, "Invoiced")]
    [InlineData("DoUzupelnienia", false, "1000", true, "MissingDetails")]
    [InlineData("DoUzupelnienia", true, "", true, "MissingEstimate")]
    [InlineData("WRealizacji", true, "1000", false, "AwaitingModernizationProtocol")]
    [InlineData("Gotowe72h", true, "1000", true, "ReadyToStartExecution")]
    public void Calendar_completeness_rule_is_preserved(
        string businessStatus,
        bool specialistTechnicalComplete,
        string estimatedAmount,
        bool modernizationProtocolApproved,
        string expected)
    {
        var actual = OrdersV2CalendarNotificationRules.ComputeCalendarCompletenessStatus(
            businessStatus,
            specialistTechnicalComplete,
            estimatedAmount,
            modernizationProtocolApproved);

        Assert.Equal(expected, actual);
    }

    [Fact]
    public void Template_day_matching_rule_is_preserved()
    {
        var monday = new DateOnly(2026, 3, 2);
        var sunday = new DateOnly(2026, 3, 8);

        Assert.True(OrdersV2CalendarNotificationRules.MatchesTemplateDay(monday, 1));
        Assert.True(OrdersV2CalendarNotificationRules.MatchesTemplateDay(sunday, 7));
        Assert.False(OrdersV2CalendarNotificationRules.MatchesTemplateDay(monday, 7));
    }
}
