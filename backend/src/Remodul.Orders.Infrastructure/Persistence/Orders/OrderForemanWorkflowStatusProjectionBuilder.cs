using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Application.Workflow;
using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Infrastructure.Persistence;

internal static class OrderForemanWorkflowStatusProjectionBuilder
{
    internal static OrderForemanBeforePartnerConfirmationResponse BuildBeforePartnerConfirmation(
        OrderForemanWorkflowState workflowState,
        string? decisionNote)
    {
        var status = workflowState.BeforeApprovalState switch
        {
            ForemanApprovalState.Pending => "pending",
            ForemanApprovalState.Approved => "confirmed",
            ForemanApprovalState.Rejected => "rejected",
            _ => "not_sent",
        };

        return new OrderForemanBeforePartnerConfirmationResponse(
            Status: status,
            SentAt: workflowState.BeforeSubmittedAt?.ToString("O"),
            ConfirmedAt: workflowState.BeforeApprovedAt?.ToString("O"),
            DecisionNote: decisionNote);
    }

    internal static OrderForemanBeforeApprovalResponse BuildBeforeApproval(OrderForemanWorkflowState workflowState)
    {
        var hasDecisionMetadata = workflowState.BeforeApprovalState == ForemanApprovalState.Approved;

        return new OrderForemanBeforeApprovalResponse(
            State: OrderForemanWorkflowWireMapper.ToWire(workflowState.BeforeApprovalState),
            SubmittedAt: workflowState.BeforeSubmittedAt?.ToString("O"),
            ApprovedByRole: hasDecisionMetadata && workflowState.BeforeApprovedByRole.HasValue
                ? OrdersRoleMapper.ToWire(workflowState.BeforeApprovedByRole.Value)
                : null,
            ApprovedAt: hasDecisionMetadata ? workflowState.BeforeApprovedAt?.ToString("O") : null);
    }

    internal static OrderForemanAfterPartnerConfirmationResponse BuildAfterPartnerConfirmation(
        OrderForemanWorkflowState workflowState,
        IReadOnlyList<OrderForemanAfterAttemptResponse> afterAttempts)
    {
        var latestAttempt = afterAttempts.FirstOrDefault();
        var status = latestAttempt?.Status switch
        {
            "pending" when workflowState.AfterStatus == ForemanWorkflowStepStatus.Submitted => "pending",
            "approved" when workflowState.AfterStatus == ForemanWorkflowStepStatus.Confirmed => "confirmed",
            "rejected" => "rejected",
            _ when workflowState.AfterStatus == ForemanWorkflowStepStatus.Submitted => "pending",
            _ when workflowState.AfterStatus == ForemanWorkflowStepStatus.Confirmed => "confirmed",
            _ => "not_sent",
        };

        return new OrderForemanAfterPartnerConfirmationResponse(
            Status: status,
            SentAt: latestAttempt?.SubmittedAt,
            ConfirmedAt: latestAttempt?.DecidedAt,
            DecisionNote: latestAttempt?.DecisionNote,
            ApprovedByRole: string.Equals(status, "confirmed", StringComparison.Ordinal) ? latestAttempt?.DecidedByRole : null);
    }

    internal static OrderForemanWorkflowStepStatusesResponse BuildStepStatuses(
        OrderForemanWorkflowState workflowState,
        string rawForemanWorkflowStatus,
        string foremanCompletionState)
    {
        if (string.Equals(foremanCompletionState, OrderForemanWorkflowWireContract.States.Done, StringComparison.Ordinal))
        {
            return new OrderForemanWorkflowStepStatusesResponse(
                Before: "done",
                During: "done",
                After: "done");
        }

        var before = workflowState.BeforeStatus switch
        {
            ForemanWorkflowStepStatus.InProgress => "in_progress",
            ForemanWorkflowStepStatus.Submitted => "submitted",
            ForemanWorkflowStepStatus.Confirmed => "done",
            _ => "todo",
        };

        var duringBlocked = workflowState.BeforeStatus != ForemanWorkflowStepStatus.Confirmed
            || rawForemanWorkflowStatus is "OCZEKUJE_DECYZJI_KOORDYNATORA" or "WSTRZYMANE";
        var during = workflowState.DuringStatus switch
        {
            ForemanWorkflowStepStatus.Confirmed => "done",
            _ when duringBlocked => "blocked",
            _ when workflowState.CurrentStep == ForemanWorkflowStep.During => "in_progress",
            _ => "todo",
        };

        var afterBlocked = workflowState.DuringStatus != ForemanWorkflowStepStatus.Confirmed;
        var after = workflowState.AfterStatus switch
        {
            ForemanWorkflowStepStatus.Confirmed when workflowState.CurrentStep == ForemanWorkflowStep.Done => "done",
            ForemanWorkflowStepStatus.Confirmed => "confirmed",
            ForemanWorkflowStepStatus.Submitted => "submitted",
            ForemanWorkflowStepStatus.InProgress => "in_progress",
            _ when afterBlocked => "blocked",
            _ => "todo",
        };

        return new OrderForemanWorkflowStepStatusesResponse(
            Before: before,
            During: during,
            After: after);
    }

    internal static ForemanWorkflowStatusInfo BuildStatusInfo(
        string rawForemanWorkflowStatus,
        OrderForemanWorkflowState workflowState,
        OrderForemanBeforeApprovalResponse beforeApproval,
        string foremanCompletionState)
    {
        if (string.Equals(foremanCompletionState, OrderForemanWorkflowWireContract.States.Done, StringComparison.Ordinal))
        {
            return new ForemanWorkflowStatusInfo(
                NextAction: "ReturnToList",
                WaitingOwner: null,
                WaitingReason: null,
                WaitingSlaMinutes: null);
        }

        if (workflowState.BeforeApprovalState == ForemanApprovalState.Pending)
        {
            return new ForemanWorkflowStatusInfo(
                NextAction: "CheckStatus",
                WaitingOwner: "coordinator",
                WaitingReason: "Oczekiwanie na decyzje koordynatora dla kroku PRZED.",
                WaitingSlaMinutes: 120);
        }

        return rawForemanWorkflowStatus switch
        {
            OrderForemanWorkflowWireContract.VisibleStatuses.WaitingForCoordinatorApproval
                when workflowState.AfterStatus == ForemanWorkflowStepStatus.Submitted => new ForemanWorkflowStatusInfo(
                NextAction: "CheckStatus",
                WaitingOwner: "coordinator",
                WaitingReason: "Oczekiwanie na decyzje koordynatora dla kroku PO.",
                WaitingSlaMinutes: 120),
            "OCZEKUJE_DECYZJI_KOORDYNATORA" => new ForemanWorkflowStatusInfo(
                NextAction: "CheckStatus",
                WaitingOwner: "coordinator",
                WaitingReason: "Oczekiwanie na decyzje koordynatora dla zmiany zakresu.",
                WaitingSlaMinutes: 60),
            "WSTRZYMANE" => new ForemanWorkflowStatusInfo(
                NextAction: "CheckStatus",
                WaitingOwner: "client",
                WaitingReason: "Realizacja wstrzymana do czasu decyzji po stronie partnera/koordynatora.",
                WaitingSlaMinutes: 240),
            _ => new ForemanWorkflowStatusInfo(
                NextAction: workflowState.CurrentStep switch
                {
                    ForemanWorkflowStep.After when workflowState.AfterStatus == ForemanWorkflowStepStatus.Confirmed => "FinalizeAfter",
                    ForemanWorkflowStep.During => "ContinueDuring",
                    ForemanWorkflowStep.After => "OpenAfter",
                    _ => "OpenBefore",
                },
                WaitingOwner: null,
                WaitingReason: null,
                WaitingSlaMinutes: null),
        };
    }

    internal static OrderForemanWorkflowProgressResponse BuildWorkflowProgress(
        OrderForemanWorkflowState workflowState,
        OrderForemanWorkflowStepStatusesResponse stepStatuses,
        string foremanCompletionState,
        OrdersActorContext actor)
    {
        var rootActions = OrderForemanWorkflowProgressPolicy.BuildRootActions(
            workflowState,
            foremanCompletionState,
            actor.Role);

        var steps = new List<OrderForemanWorkflowProgressStepResponse>
        {
            new(
                StepId: OrderForemanWorkflowWireContract.Steps.Before,
                Status: stepStatuses.Before,
                CanOpen: true,
                AvailableActions: OrderForemanWorkflowProgressPolicy.BuildStepActions(
                    OrderForemanWorkflowWireContract.Steps.Before,
                    workflowState,
                    actor.Role)),
            new(
                StepId: OrderForemanWorkflowWireContract.Steps.During,
                Status: stepStatuses.During,
                CanOpen: workflowState.BeforeStatus == ForemanWorkflowStepStatus.Confirmed
                         || stepStatuses.During == OrderForemanWorkflowWireContract.States.Done,
                AvailableActions: OrderForemanWorkflowProgressPolicy.BuildStepActions(
                    OrderForemanWorkflowWireContract.Steps.During,
                    workflowState,
                    actor.Role)),
            new(
                StepId: OrderForemanWorkflowWireContract.Steps.After,
                Status: stepStatuses.After,
                CanOpen: workflowState.DuringStatus == ForemanWorkflowStepStatus.Confirmed
                         || stepStatuses.After is OrderForemanWorkflowWireContract.States.Submitted
                             or OrderForemanWorkflowWireContract.States.Done
                             or OrderForemanWorkflowWireContract.States.InProgress,
                AvailableActions: OrderForemanWorkflowProgressPolicy.BuildStepActions(
                    OrderForemanWorkflowWireContract.Steps.After,
                    workflowState,
                    actor.Role)),
        };

        return new OrderForemanWorkflowProgressResponse(
            Version: workflowState.Version,
            CurrentStep: OrderForemanWorkflowWireMapper.ToWire(workflowState.CurrentStep),
            Steps: steps,
            AvailableActions: rootActions);
    }
}
