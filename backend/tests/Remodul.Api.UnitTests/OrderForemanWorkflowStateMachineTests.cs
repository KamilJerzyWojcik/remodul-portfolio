using Remodul.Orders.Domain.Workflow;

namespace Remodul.Api.UnitTests;

public sealed class OrderForemanWorkflowStateMachineTests
{
    [Fact]
    public void Before_submit_keeps_current_step_before_until_approval()
    {
        var state = OrderForemanWorkflowStateMachine.CreateDefault();

        Assert.Equal(ForemanWorkflowStep.Before, state.CurrentStep);
        Assert.Equal(ForemanWorkflowStepStatus.NotStarted, state.BeforeStatus);
        Assert.Equal(ForemanWorkflowStepStatus.NotStarted, state.DuringStatus);
        Assert.Equal(ForemanApprovalState.NotRequested, state.BeforeApprovalState);

        state = OrderForemanWorkflowStateMachine.ApplyBeforeMediaCompleted(
            state,
            new DateTimeOffset(2026, 03, 05, 9, 0, 0, TimeSpan.Zero));
        state = OrderForemanWorkflowStateMachine.ApplyBeforeSubmitted(
            state,
            new DateTimeOffset(2026, 03, 05, 9, 5, 0, TimeSpan.Zero));

        Assert.Equal(ForemanWorkflowStep.Before, state.CurrentStep);
        Assert.Equal(ForemanWorkflowStepStatus.Submitted, state.BeforeStatus);
        Assert.Equal(ForemanWorkflowStepStatus.NotStarted, state.DuringStatus);
        Assert.Equal(ForemanApprovalState.Pending, state.BeforeApprovalState);
        Assert.Equal(2, state.Version);
    }

    [Fact]
    public void Coordinator_approval_unlocks_during_and_persists_audit_role()
    {
        var state = OrderForemanWorkflowStateMachine.CreateDefault();
        state = OrderForemanWorkflowStateMachine.ApplyBeforeSubmitted(
            state,
            new DateTimeOffset(2026, 03, 05, 9, 5, 0, TimeSpan.Zero));

        state = OrderForemanWorkflowStateMachine.ApplyBeforeDecision(
            state,
            actorRole: OrdersRole.Koordynator,
            decision: ForemanDecision.Approved,
            occurredAt: new DateTimeOffset(2026, 03, 05, 9, 10, 0, TimeSpan.Zero));

        Assert.Equal(ForemanWorkflowStep.During, state.CurrentStep);
        Assert.Equal(ForemanWorkflowStepStatus.Confirmed, state.BeforeStatus);
        Assert.Equal(ForemanApprovalState.Approved, state.BeforeApprovalState);
        Assert.Equal(OrdersRole.Koordynator, state.BeforeApprovedByRole);
        Assert.Equal(2, state.Version);
    }

    [Fact]
    public void During_complete_moves_workflow_to_after()
    {
        var state = OrderForemanWorkflowStateMachine.CreateDefault();
        state = OrderForemanWorkflowStateMachine.ApplyBeforeSubmitted(
            state,
            new DateTimeOffset(2026, 03, 05, 9, 5, 0, TimeSpan.Zero));
        state = OrderForemanWorkflowStateMachine.ApplyBeforeDecision(
            state,
            actorRole: OrdersRole.Partner,
            decision: ForemanDecision.Approved,
            occurredAt: new DateTimeOffset(2026, 03, 05, 9, 10, 0, TimeSpan.Zero));

        state = OrderForemanWorkflowStateMachine.ApplyDuringCompleted(
            state,
            new DateTimeOffset(2026, 03, 05, 11, 0, 0, TimeSpan.Zero));

        Assert.Equal(ForemanWorkflowStep.After, state.CurrentStep);
        Assert.Equal(ForemanWorkflowStepStatus.Confirmed, state.DuringStatus);
        Assert.Equal(3, state.Version);
    }

    [Fact]
    public void After_submit_approval_and_finalize_closes_workflow()
    {
        var state = ApprovedBeforeState();

        state = OrderForemanWorkflowStateMachine.ApplyDuringCompleted(
            state,
            new DateTimeOffset(2026, 03, 05, 11, 0, 0, TimeSpan.Zero));
        state = OrderForemanWorkflowStateMachine.ApplyAfterMediaCompleted(
            state,
            new DateTimeOffset(2026, 03, 05, 12, 0, 0, TimeSpan.Zero));
        state = OrderForemanWorkflowStateMachine.ApplyAfterSubmitted(
            state,
            new DateTimeOffset(2026, 03, 05, 12, 5, 0, TimeSpan.Zero));
        state = OrderForemanWorkflowStateMachine.ApplyAfterDecision(
            state,
            ForemanDecision.Approved,
            new DateTimeOffset(2026, 03, 05, 12, 10, 0, TimeSpan.Zero));
        state = OrderForemanWorkflowStateMachine.ApplyAfterFinalized(
            state,
            new DateTimeOffset(2026, 03, 05, 12, 15, 0, TimeSpan.Zero));

        Assert.Equal(ForemanWorkflowStep.Done, state.CurrentStep);
        Assert.Equal(ForemanWorkflowStepStatus.Confirmed, state.AfterStatus);
        Assert.Equal(7, state.Version);
    }

    [Fact]
    public void Rejected_before_returns_to_before_in_progress()
    {
        var state = OrderForemanWorkflowStateMachine.CreateDefault();
        state = OrderForemanWorkflowStateMachine.ApplyBeforeSubmitted(
            state,
            new DateTimeOffset(2026, 03, 05, 9, 5, 0, TimeSpan.Zero));

        state = OrderForemanWorkflowStateMachine.ApplyBeforeDecision(
            state,
            OrdersRole.Koordynator,
            ForemanDecision.Rejected,
            new DateTimeOffset(2026, 03, 05, 9, 10, 0, TimeSpan.Zero));

        Assert.Equal(ForemanWorkflowStep.Before, state.CurrentStep);
        Assert.Equal(ForemanWorkflowStepStatus.InProgress, state.BeforeStatus);
        Assert.Equal(ForemanApprovalState.Rejected, state.BeforeApprovalState);
        Assert.Equal(OrdersRole.Koordynator, state.BeforeApprovedByRole);
        Assert.Equal(2, state.Version);
    }

    [Fact]
    public void Rejected_after_returns_after_to_in_progress()
    {
        var state = ApprovedBeforeState();
        state = OrderForemanWorkflowStateMachine.ApplyDuringCompleted(
            state,
            new DateTimeOffset(2026, 03, 05, 11, 0, 0, TimeSpan.Zero));
        state = OrderForemanWorkflowStateMachine.ApplyAfterSubmitted(
            state,
            new DateTimeOffset(2026, 03, 05, 12, 5, 0, TimeSpan.Zero));

        state = OrderForemanWorkflowStateMachine.ApplyAfterDecision(
            state,
            ForemanDecision.Rejected,
            new DateTimeOffset(2026, 03, 05, 12, 10, 0, TimeSpan.Zero));

        Assert.Equal(ForemanWorkflowStep.After, state.CurrentStep);
        Assert.Equal(ForemanWorkflowStepStatus.InProgress, state.AfterStatus);
        Assert.Equal(5, state.Version);
    }

    [Fact]
    public void Idempotent_transitions_do_not_increment_version()
    {
        var occurredAt = new DateTimeOffset(2026, 03, 05, 9, 0, 0, TimeSpan.Zero);
        var state = OrderForemanWorkflowStateMachine.CreateDefault();

        state = OrderForemanWorkflowStateMachine.ApplyBeforeSubmitted(state, occurredAt);
        var submittedAgain = OrderForemanWorkflowStateMachine.ApplyBeforeSubmitted(state, occurredAt.AddMinutes(1));

        Assert.Same(state, submittedAgain);
        Assert.Equal(1, submittedAgain.Version);

        var approved = OrderForemanWorkflowStateMachine.ApplyBeforeDecision(
            submittedAgain,
            OrdersRole.Koordynator,
            ForemanDecision.Approved,
            occurredAt.AddMinutes(2));
        var approvedAgain = OrderForemanWorkflowStateMachine.ApplyBeforeDecision(
            approved,
            OrdersRole.Koordynator,
            ForemanDecision.Approved,
            occurredAt.AddMinutes(3));

        Assert.Same(approved, approvedAgain);
        Assert.Equal(2, approvedAgain.Version);
    }

    private static OrderForemanWorkflowState ApprovedBeforeState()
    {
        var state = OrderForemanWorkflowStateMachine.CreateDefault();
        state = OrderForemanWorkflowStateMachine.ApplyBeforeSubmitted(
            state,
            new DateTimeOffset(2026, 03, 05, 9, 5, 0, TimeSpan.Zero));
        return OrderForemanWorkflowStateMachine.ApplyBeforeDecision(
            state,
            OrdersRole.Koordynator,
            ForemanDecision.Approved,
            new DateTimeOffset(2026, 03, 05, 9, 10, 0, TimeSpan.Zero));
    }
}
