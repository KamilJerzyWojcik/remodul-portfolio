using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Domain.Calendar;

public static class OrdersCalendarRules
{
    public static string ComputeCalendarCompletenessStatus(
        string businessStatus,
        bool specialistTechnicalComplete,
        string estimatedAmount,
        bool modernizationProtocolApproved)
    {
        if (OrderStatusMapper.TryParse(businessStatus, out var status))
        {
            if (status is OrderStatus.FakturaWystawiona or OrderStatus.Zamkniete)
                return "Invoiced";
        }

        if (!specialistTechnicalComplete)
            return "MissingDetails";
        if (string.IsNullOrWhiteSpace(estimatedAmount))
            return "MissingEstimate";
        if (businessStatus == "Gotowe72h")
            return "ReadyToStartExecution";

        if (businessStatus is "WRealizacji" or "WystawianieFaktury" && !modernizationProtocolApproved)
            return "AwaitingModernizationProtocol";

        return "Complete";
    }

    public static bool MatchesTemplateDay(DateOnly date, int templateDayOfWeek)
    {
        var current = date.DayOfWeek switch
        {
            DayOfWeek.Monday => 1,
            DayOfWeek.Tuesday => 2,
            DayOfWeek.Wednesday => 3,
            DayOfWeek.Thursday => 4,
            DayOfWeek.Friday => 5,
            DayOfWeek.Saturday => 6,
            DayOfWeek.Sunday => 7,
            _ => 0,
        };

        return current == templateDayOfWeek;
    }
}
