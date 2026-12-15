using Remodul.Orders.Application.Workflow;
using Remodul.Orders.Domain.Workflow;

internal static class OrdersV2WorkflowRules
{
    internal static string? NormalizeFormStage(string stage)
        => OrdersWorkflowFacade.NormalizeFormStage(stage);

    internal static bool HasTransitionPermission(string ordersRole, string action)
        => OrdersWorkflowFacade.HasTransitionPermission(ordersRole, action);

    internal static bool CanTransition(string status, string action)
        => OrdersWorkflowFacade.CanTransition(status, action);

    internal static int GetMissingFieldsCount(string businessStatus, string formStage)
        => OrdersWorkflowFacade.GetMissingFieldsCount(businessStatus, formStage);

    internal static bool ComputeRequiresAction(string ordersRole, string businessStatus, string? crewStatus)
        => OrdersWorkflowFacade.ComputeRequiresAction(ordersRole, businessStatus, crewStatus);

    internal static string ComputeForemanWorkflowStatus(
        string businessStatus,
        bool afterSubmitPending = false,
        bool towarIssueReported = false,
        bool scopeIssueAwaitingDecision = false)
    {
        if (!OrderStatusMapper.TryParse(businessStatus, out var status))
            return "GOTOWA_DO_STARTU";

        return status switch
        {
            OrderStatus.WRealizacji when scopeIssueAwaitingDecision => "OCZEKUJE_DECYZJI_KOORDYNATORA",
            OrderStatus.WRealizacji when towarIssueReported => "WSTRZYMANE",
            OrderStatus.WRealizacji when afterSubmitPending => "OCZEKUJE_AKCEPTACJI_PARTNERA",
            OrderStatus.WRealizacji => "W_REALIZACJI",
            OrderStatus.WystawianieFaktury
                or OrderStatus.FakturaWystawiona
                or OrderStatus.Zamkniete
                or OrderStatus.Odwolane => "ZAMKNIETA",
            _ => "GOTOWA_DO_STARTU",
        };
    }
}
