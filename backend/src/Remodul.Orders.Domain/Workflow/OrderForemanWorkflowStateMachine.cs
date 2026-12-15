namespace Remodul.Orders.Domain.Workflow;

public sealed record OrderForemanWorkflowState(
    long Version,
    ForemanWorkflowStep CurrentStep,
    ForemanWorkflowStepStatus BeforeStatus,
    ForemanWorkflowStepStatus DuringStatus,
    ForemanWorkflowStepStatus AfterStatus,
    ForemanApprovalState BeforeApprovalState,
    DateTimeOffset? BeforeSubmittedAt,
    OrdersRole? BeforeApprovedByRole,
    DateTimeOffset? BeforeApprovedAt);

public static class OrderForemanWorkflowStateMachine
{
    public static OrderForemanWorkflowState CreateDefault()
        => new(
            Version: 0,
            CurrentStep: ForemanWorkflowStep.Before,
            BeforeStatus: ForemanWorkflowStepStatus.NotStarted,
            DuringStatus: ForemanWorkflowStepStatus.NotStarted,
            AfterStatus: ForemanWorkflowStepStatus.NotStarted,
            BeforeApprovalState: ForemanApprovalState.NotRequested,
            BeforeSubmittedAt: null,
            BeforeApprovedByRole: null,
            BeforeApprovedAt: null);

    public static OrderForemanWorkflowState ApplyBeforeStarted(
        OrderForemanWorkflowState state,
        DateTimeOffset occurredAt)
    {
        if (state.BeforeStatus is ForemanWorkflowStepStatus.InProgress or ForemanWorkflowStepStatus.Submitted or ForemanWorkflowStepStatus.Confirmed)
        {
            return state;
        }

        return Next(
            state,
            state with
            {
                BeforeStatus = ForemanWorkflowStepStatus.InProgress,
                CurrentStep = ForemanWorkflowStep.Before,
            });
    }

    public static OrderForemanWorkflowState ApplyBeforeMediaCompleted(
        OrderForemanWorkflowState state,
        DateTimeOffset occurredAt)
    {
        if (state.BeforeStatus is ForemanWorkflowStepStatus.InProgress or ForemanWorkflowStepStatus.Submitted or ForemanWorkflowStepStatus.Confirmed)
        {
            return state;
        }

        return Next(
            state,
            state with
            {
                BeforeStatus = ForemanWorkflowStepStatus.InProgress,
                CurrentStep = ForemanWorkflowStep.Before,
            });
    }

    public static OrderForemanWorkflowState ApplyBeforeSubmitted(
        OrderForemanWorkflowState state,
        DateTimeOffset occurredAt)
    {
        if (state.BeforeStatus == ForemanWorkflowStepStatus.Submitted && state.BeforeApprovalState == ForemanApprovalState.Pending)
        {
            return state;
        }

        if (state.BeforeStatus == ForemanWorkflowStepStatus.Confirmed && state.BeforeApprovalState == ForemanApprovalState.Approved)
        {
            return state;
        }

        return Next(
            state,
            state with
            {
                BeforeStatus = ForemanWorkflowStepStatus.Submitted,
                CurrentStep = ForemanWorkflowStep.Before,
                BeforeApprovalState = ForemanApprovalState.Pending,
                BeforeSubmittedAt = occurredAt,
                BeforeApprovedByRole = null,
                BeforeApprovedAt = null,
            });
    }

    public static OrderForemanWorkflowState ApplyBeforeMediaArchived(
        OrderForemanWorkflowState state,
        int remainingActiveCount,
        DateTimeOffset occurredAt)
    {
        if (state.BeforeStatus is ForemanWorkflowStepStatus.Submitted or ForemanWorkflowStepStatus.Confirmed)
        {
            return state;
        }

        return Next(
            state,
            state with
            {
                BeforeStatus = remainingActiveCount > 0 || state.BeforeStatus == ForemanWorkflowStepStatus.InProgress
                    ? ForemanWorkflowStepStatus.InProgress
                    : ForemanWorkflowStepStatus.NotStarted,
                CurrentStep = ForemanWorkflowStep.Before,
            });
    }

    public static OrderForemanWorkflowState ApplyBeforeDecision(
        OrderForemanWorkflowState state,
        OrdersRole? actorRole,
        ForemanDecision decision,
        DateTimeOffset occurredAt)
    {
        if (decision == ForemanDecision.Approved)
        {
            if (state.BeforeApprovalState == ForemanApprovalState.Approved)
            {
                return state;
            }

            return Next(
                state,
                state with
                {
                    CurrentStep = ForemanWorkflowStep.During,
                    BeforeStatus = ForemanWorkflowStepStatus.Confirmed,
                    BeforeApprovalState = ForemanApprovalState.Approved,
                    BeforeApprovedByRole = actorRole,
                    BeforeApprovedAt = occurredAt,
                });
        }

        return Next(
            state,
            state with
            {
                CurrentStep = ForemanWorkflowStep.Before,
                BeforeStatus = ForemanWorkflowStepStatus.InProgress,
                BeforeApprovalState = ForemanApprovalState.Rejected,
                BeforeApprovedByRole = actorRole,
                BeforeApprovedAt = occurredAt,
            });
    }

    public static OrderForemanWorkflowState ApplyDuringCompleted(
        OrderForemanWorkflowState state,
        DateTimeOffset occurredAt)
    {
        if (state.DuringStatus == ForemanWorkflowStepStatus.Confirmed && state.CurrentStep is ForemanWorkflowStep.After or ForemanWorkflowStep.Done)
        {
            return state;
        }

        return Next(
            state,
            state with
            {
                CurrentStep = ForemanWorkflowStep.After,
                DuringStatus = ForemanWorkflowStepStatus.Confirmed,
            });
    }

    public static OrderForemanWorkflowState ApplyAfterMediaCompleted(
        OrderForemanWorkflowState state,
        DateTimeOffset occurredAt)
    {
        if (state.AfterStatus is ForemanWorkflowStepStatus.InProgress or ForemanWorkflowStepStatus.Submitted or ForemanWorkflowStepStatus.Confirmed)
        {
            return state;
        }

        return Next(
            state,
            state with
            {
                CurrentStep = ForemanWorkflowStep.After,
                AfterStatus = ForemanWorkflowStepStatus.InProgress,
            });
    }

    public static OrderForemanWorkflowState ApplyAfterSubmitted(
        OrderForemanWorkflowState state,
        DateTimeOffset occurredAt)
    {
        if (state.AfterStatus == ForemanWorkflowStepStatus.Submitted)
        {
            return state;
        }

        if (state.AfterStatus == ForemanWorkflowStepStatus.Confirmed && state.CurrentStep == ForemanWorkflowStep.Done)
        {
            return state;
        }

        return Next(
            state,
            state with
            {
                CurrentStep = ForemanWorkflowStep.After,
                AfterStatus = ForemanWorkflowStepStatus.Submitted,
            });
    }

    public static OrderForemanWorkflowState ApplyAfterMediaArchived(
        OrderForemanWorkflowState state,
        int remainingActiveCount,
        DateTimeOffset occurredAt)
    {
        if (state.AfterStatus is ForemanWorkflowStepStatus.Submitted or ForemanWorkflowStepStatus.Confirmed)
        {
            return state;
        }

        return Next(
            state,
            state with
            {
                AfterStatus = remainingActiveCount > 0 ? ForemanWorkflowStepStatus.InProgress : ForemanWorkflowStepStatus.NotStarted,
                CurrentStep = ForemanWorkflowStep.After,
            });
    }

    public static OrderForemanWorkflowState ApplyAfterDecision(
        OrderForemanWorkflowState state,
        ForemanDecision decision,
        DateTimeOffset occurredAt)
    {
        if (decision == ForemanDecision.Approved)
        {
            if (state.AfterStatus == ForemanWorkflowStepStatus.Confirmed)
            {
                return state;
            }

            return Next(
                state,
                state with
                {
                    CurrentStep = ForemanWorkflowStep.After,
                    AfterStatus = ForemanWorkflowStepStatus.Confirmed,
                });
        }

        return Next(
            state,
            state with
            {
                CurrentStep = ForemanWorkflowStep.After,
                AfterStatus = ForemanWorkflowStepStatus.InProgress,
            });
    }

    public static OrderForemanWorkflowState ApplyAfterFinalized(
        OrderForemanWorkflowState state,
        DateTimeOffset occurredAt)
    {
        if (state.AfterStatus != ForemanWorkflowStepStatus.Confirmed)
        {
            return state;
        }

        if (state.CurrentStep == ForemanWorkflowStep.Done)
        {
            return state;
        }

        return Next(
            state,
            state with
            {
                CurrentStep = ForemanWorkflowStep.Done,
            });
    }

    private static OrderForemanWorkflowState Next(
        OrderForemanWorkflowState previous,
        OrderForemanWorkflowState next)
        => next with
        {
            Version = previous.Version + 1,
        };
}
