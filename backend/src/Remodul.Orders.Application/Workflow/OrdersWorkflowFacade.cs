using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Application.Workflow;

public static class OrdersWorkflowFacade
{
    public static string? NormalizeFormStage(string stage)
        => OrdersWorkflowRules.NormalizeFormStage(stage);

    public static bool HasTransitionPermission(string ordersRole, string action)
        => OrdersWorkflowRules.HasTransitionPermission(ordersRole, action);

    public static bool CanTransition(string status, string action)
        => OrdersWorkflowRules.CanTransition(status, action);

    public static int GetMissingFieldsCount(string businessStatus, string formStage)
        => OrdersWorkflowRules.GetMissingFieldsCount(businessStatus, formStage);

    public static bool ComputeRequiresAction(string ordersRole, string businessStatus, string? crewStatus)
        => OrdersWorkflowRules.ComputeRequiresAction(ordersRole, businessStatus, crewStatus);
}
