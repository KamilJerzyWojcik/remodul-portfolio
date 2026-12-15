namespace Remodul.Orders.Domain.Orders.Policies;

public static class OrdersPlanningCompletenessPolicy
{
    public static bool IsPlanningWindowValid(DateOnly from, DateOnly to)
        => to >= from;

    public static bool IsFutureWindowLimitValid(int? limit)
        => limit is null || (limit.Value >= 1 && limit.Value <= 365);
}
