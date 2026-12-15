namespace Remodul.Orders.Domain.Workflow;

public enum ForemanWorkflowStep
{
    Before = 1,
    During = 2,
    After = 3,
    Done = 4,
}

public enum ForemanWorkflowStepStatus
{
    NotStarted = 1,
    InProgress = 2,
    Submitted = 3,
    Confirmed = 4,
}

public enum ForemanApprovalState
{
    NotRequested = 1,
    Pending = 2,
    Approved = 3,
    Rejected = 4,
}
