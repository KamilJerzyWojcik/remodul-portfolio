using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Application.Workflow;

public static class OrderForemanWorkflowProgressPolicy
{
    public static List<string> BuildRootActions(
        OrderForemanWorkflowState workflowState,
        string foremanCompletionState,
        OrdersRole actorRole)
    {
        var actions = new List<string>();
        if (string.Equals(foremanCompletionState, OrderForemanWorkflowWireContract.States.Done, StringComparison.Ordinal))
        {
            actions.Add(OrderForemanWorkflowWireContract.RootActions.ReturnToList);
            return actions;
        }

        actions.Add(
            workflowState.CurrentStep switch
            {
                ForemanWorkflowStep.After
                    when workflowState.AfterStatus == ForemanWorkflowStepStatus.Confirmed
                    => OrderForemanWorkflowWireContract.RootActions.FinalizeAfter,
                ForemanWorkflowStep.During => OrderForemanWorkflowWireContract.RootActions.ContinueDuring,
                ForemanWorkflowStep.After => OrderForemanWorkflowWireContract.RootActions.OpenAfter,
                _ => OrderForemanWorkflowWireContract.RootActions.OpenBefore,
            });

        if (workflowState.BeforeApprovalState == ForemanApprovalState.Pending && actorRole == OrdersRole.Koordynator)
        {
            actions.Add(OrderForemanWorkflowWireContract.RootActions.ConfirmBefore);
        }

        if (workflowState.AfterStatus == ForemanWorkflowStepStatus.Submitted && actorRole == OrdersRole.Koordynator)
        {
            actions.Add(OrderForemanWorkflowWireContract.RootActions.ConfirmAfter);
            actions.Add(OrderForemanWorkflowWireContract.RootActions.RejectAfter);
        }

        return actions;
    }

    public static List<string> BuildStepActions(
        string stepId,
        OrderForemanWorkflowState workflowState,
        OrdersRole actorRole)
    {
        var actions = new List<string>();
        if (!OrderForemanWorkflowWireMapper.TryParseStep(stepId, out var step))
            return actions;

        switch (step)
        {
            case ForemanWorkflowStep.Before:
                if (workflowState.BeforeApprovalState == ForemanApprovalState.Pending && actorRole == OrdersRole.Koordynator)
                {
                    actions.Add(OrderForemanWorkflowWireContract.StepActions.Confirm);
                }
                else
                {
                    actions.Add(OrderForemanWorkflowWireContract.StepActions.Open);
                }

                break;
            case ForemanWorkflowStep.During:
                if (workflowState.BeforeStatus == ForemanWorkflowStepStatus.Confirmed)
                {
                    actions.Add(OrderForemanWorkflowWireContract.StepActions.Open);
                }

                if (workflowState.CurrentStep == ForemanWorkflowStep.During && actorRole is OrdersRole.Podwykonawca or OrdersRole.Pracownik)
                {
                    actions.Add(OrderForemanWorkflowWireContract.StepActions.Complete);
                }

                break;
            case ForemanWorkflowStep.After:
                if (workflowState.DuringStatus == ForemanWorkflowStepStatus.Confirmed)
                {
                    actions.Add(OrderForemanWorkflowWireContract.StepActions.Open);
                }

                if (workflowState.AfterStatus == ForemanWorkflowStepStatus.Submitted && actorRole == OrdersRole.Koordynator)
                {
                    actions.Add(OrderForemanWorkflowWireContract.StepActions.Confirm);
                    actions.Add(OrderForemanWorkflowWireContract.StepActions.Reject);
                }

                if (workflowState.AfterStatus == ForemanWorkflowStepStatus.Confirmed
                    && workflowState.CurrentStep != ForemanWorkflowStep.Done)
                {
                    actions.Add(OrderForemanWorkflowWireContract.StepActions.Finalize);
                }

                break;
        }

        return actions;
    }

    public static List<string> BuildPartnerDetailActions(
        OrderForemanWorkflowState workflowState,
        string businessStatus,
        OrdersRole actorRole)
    {
        if (actorRole != OrdersRole.Partner)
        {
            return [];
        }

        if (OrderStatusMapper.TryParse(businessStatus, out var status) && status == OrderStatus.Zamkniete)
        {
            return [];
        }

        if (workflowState.BeforeApprovalState == ForemanApprovalState.Pending)
        {
            return
            [
                OrderForemanWorkflowWireContract.RootActions.ApproveBefore,
                OrderForemanWorkflowWireContract.RootActions.RejectBefore,
            ];
        }

        if (workflowState.AfterStatus == ForemanWorkflowStepStatus.Submitted)
        {
            return
            [
                OrderForemanWorkflowWireContract.RootActions.ApproveAfter,
                OrderForemanWorkflowWireContract.RootActions.RejectAfter,
            ];
        }

        return [];
    }
}
