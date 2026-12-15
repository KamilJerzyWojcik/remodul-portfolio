using Remodul.Orders.Domain.Calendar;

namespace Remodul.Orders.Application.Workflow;

public static class OrdersCalendarNotificationFacade
{
    public static string ComputeCalendarCompletenessStatus(
        string businessStatus,
        bool specialistTechnicalComplete,
        string estimatedAmount,
        bool modernizationProtocolApproved)
        => OrdersCalendarRules.ComputeCalendarCompletenessStatus(
            businessStatus,
            specialistTechnicalComplete,
            estimatedAmount,
            modernizationProtocolApproved);

    public static bool MatchesTemplateDay(DateOnly date, int templateDayOfWeek)
        => OrdersCalendarRules.MatchesTemplateDay(date, templateDayOfWeek);
}
