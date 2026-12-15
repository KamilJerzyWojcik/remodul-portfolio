namespace Remodul.Orders.Domain.Workflow;

public enum OrderCrewStatus
{
    Pending = 1,
    Completed = 2,
}

public static class OrderCrewStatusMapper
{
    public static bool TryParse(string? value, out OrderCrewStatus status)
    {
        status = value switch
        {
            "Pending" => OrderCrewStatus.Pending,
            "Completed" => OrderCrewStatus.Completed,
            _ => default,
        };

        return value is "Pending" or "Completed";
    }

    public static string ToWire(OrderCrewStatus status)
        => status switch
        {
            OrderCrewStatus.Pending => "Pending",
            OrderCrewStatus.Completed => "Completed",
            _ => string.Empty,
        };
}
