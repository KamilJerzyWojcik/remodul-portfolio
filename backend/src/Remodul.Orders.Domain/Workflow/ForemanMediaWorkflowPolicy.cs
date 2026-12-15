namespace Remodul.Orders.Domain.Workflow;

public static class ForemanMediaWorkflowPolicy
{
    public static bool IsContextLocked(OrderForemanWorkflowState workflowState, ForemanMediaContext context)
        => context switch
        {
            ForemanMediaContext.Before => workflowState.BeforeStatus is ForemanWorkflowStepStatus.Submitted or ForemanWorkflowStepStatus.Confirmed,
            ForemanMediaContext.During => workflowState.DuringStatus == ForemanWorkflowStepStatus.Confirmed,
            ForemanMediaContext.After => workflowState.AfterStatus is ForemanWorkflowStepStatus.Submitted or ForemanWorkflowStepStatus.Confirmed,
            _ => false,
        };
}
