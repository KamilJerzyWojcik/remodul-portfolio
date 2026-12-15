namespace Remodul.Orders.Domain.Workflow;

public enum OrderTransitionAction
{
    SubmitMinimumData = 1,
    CompleteTechnicalDataBefore72h = 2,
    ApplyPenalty72h = 3,
    StartExecution = 4,
    MarkExecutionDone = 5,
    MarkInvoiceIssued = 6,
    CloseOrder = 7,
    CancelOrder = 8,
}

public static class OrderTransitionActionMapper
{
    public static bool TryParse(string? value, out OrderTransitionAction action)
    {
        action = value switch
        {
            "SubmitMinimumData" => OrderTransitionAction.SubmitMinimumData,
            "CompleteTechnicalDataBefore72h" => OrderTransitionAction.CompleteTechnicalDataBefore72h,
            "ApplyPenalty72h" => OrderTransitionAction.ApplyPenalty72h,
            "StartExecution" => OrderTransitionAction.StartExecution,
            "MarkExecutionDone" => OrderTransitionAction.MarkExecutionDone,
            "MarkInvoiceIssued" => OrderTransitionAction.MarkInvoiceIssued,
            "CloseOrder" => OrderTransitionAction.CloseOrder,
            "CancelOrder" => OrderTransitionAction.CancelOrder,
            _ => default,
        };

        return value is "SubmitMinimumData"
            or "CompleteTechnicalDataBefore72h"
            or "ApplyPenalty72h"
            or "StartExecution"
            or "MarkExecutionDone"
            or "MarkInvoiceIssued"
            or "CloseOrder"
            or "CancelOrder";
    }

    public static string ToWire(OrderTransitionAction action)
        => action switch
        {
            OrderTransitionAction.SubmitMinimumData => "SubmitMinimumData",
            OrderTransitionAction.CompleteTechnicalDataBefore72h => "CompleteTechnicalDataBefore72h",
            OrderTransitionAction.ApplyPenalty72h => "ApplyPenalty72h",
            OrderTransitionAction.StartExecution => "StartExecution",
            OrderTransitionAction.MarkExecutionDone => "MarkExecutionDone",
            OrderTransitionAction.MarkInvoiceIssued => "MarkInvoiceIssued",
            OrderTransitionAction.CloseOrder => "CloseOrder",
            OrderTransitionAction.CancelOrder => "CancelOrder",
            _ => string.Empty,
        };
}
