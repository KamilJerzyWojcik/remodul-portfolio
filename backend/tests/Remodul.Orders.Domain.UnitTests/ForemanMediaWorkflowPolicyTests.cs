using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Domain.UnitTests;

public sealed class ForemanMediaWorkflowPolicyTests
{
    [Fact]
    public void Before_and_after_media_are_locked_after_submit_or_confirm()
    {
        Assert.True(ForemanMediaWorkflowPolicy.IsContextLocked(
            DefaultState() with { BeforeStatus = ForemanWorkflowStepStatus.Submitted },
            ForemanMediaContext.Before));
        Assert.True(ForemanMediaWorkflowPolicy.IsContextLocked(
            DefaultState() with { AfterStatus = ForemanWorkflowStepStatus.Confirmed },
            ForemanMediaContext.After));
    }

    [Fact]
    public void During_media_is_locked_after_during_is_confirmed()
    {
        Assert.True(ForemanMediaWorkflowPolicy.IsContextLocked(
            DefaultState() with { DuringStatus = ForemanWorkflowStepStatus.Confirmed },
            ForemanMediaContext.During));
    }

    [Fact]
    public void Issue_and_cro_media_remain_unlocked_by_workflow_step_status()
    {
        var state = DefaultState() with
        {
            BeforeStatus = ForemanWorkflowStepStatus.Confirmed,
            DuringStatus = ForemanWorkflowStepStatus.Confirmed,
            AfterStatus = ForemanWorkflowStepStatus.Confirmed,
        };

        Assert.False(ForemanMediaWorkflowPolicy.IsContextLocked(state, ForemanMediaContext.DuringCro));
        Assert.False(ForemanMediaWorkflowPolicy.IsContextLocked(state, ForemanMediaContext.IssueTowar));
        Assert.False(ForemanMediaWorkflowPolicy.IsContextLocked(state, ForemanMediaContext.IssueScope));
    }

    private static OrderForemanWorkflowState DefaultState()
        => OrderForemanWorkflowStateMachine.CreateDefault();
}
