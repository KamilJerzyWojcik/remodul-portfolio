using Remodul.Orders.Application.Workflow;

internal static class OrdersV2CalendarNotificationRules
{
    internal static string ComputeCalendarCompletenessStatus(
        string businessStatus,
        bool specialistTechnicalComplete,
        string estimatedAmount,
        bool modernizationProtocolApproved)
        => OrdersCalendarNotificationFacade.ComputeCalendarCompletenessStatus(
            businessStatus,
            specialistTechnicalComplete,
            estimatedAmount,
            modernizationProtocolApproved);

    internal static bool MatchesTemplateDay(DateOnly date, int templateDayOfWeek)
        => OrdersCalendarNotificationFacade.MatchesTemplateDay(date, templateDayOfWeek);
}
