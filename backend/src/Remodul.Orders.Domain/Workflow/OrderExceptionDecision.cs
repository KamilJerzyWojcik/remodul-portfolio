namespace Remodul.Orders.Domain.Workflow;

public enum OrderExceptionDecision
{
    Approved = 1,
    Rejected = 2,
}

public static class OrderExceptionDecisionMapper
{
    public static bool TryParse(string? value, out OrderExceptionDecision decision)
    {
        decision = value switch
        {
            "Approved" => OrderExceptionDecision.Approved,
            "Rejected" => OrderExceptionDecision.Rejected,
            _ => default,
        };

        return value is "Approved" or "Rejected";
    }

    public static string ToWire(OrderExceptionDecision decision)
        => decision switch
        {
            OrderExceptionDecision.Approved => "Approved",
            OrderExceptionDecision.Rejected => "Rejected",
            _ => string.Empty,
        };
}
