using Remodul.Orders.Application.Workflow;
using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Infrastructure.Persistence;

internal static class OrderForemanWorkflowStatusProjection
{
    internal static string ComputeVisibleStatus(
        string businessStatus,
        OrderForemanWorkflowState workflowState,
        bool towarIssueReported = false,
        bool scopeIssueAwaitingDecision = false)
    {
        var rawStatus = ComputeRawStatus(
            businessStatus,
            workflowState,
            towarIssueReported,
            scopeIssueAwaitingDecision);
        var completionState = ComputeCompletionState(businessStatus, workflowState);
        return BuildVisibleStatus(rawStatus, completionState);
    }

    internal static string ComputeRawStatus(
        string businessStatus,
        OrderForemanWorkflowState workflowState,
        bool towarIssueReported = false,
        bool scopeIssueAwaitingDecision = false)
    {
        if (!OrderStatusMapper.TryParse(businessStatus, out var status))
            return OrderForemanWorkflowWireContract.VisibleStatuses.ReadyToStart;

        return status switch
        {
            OrderStatus.WRealizacji when scopeIssueAwaitingDecision => OrderForemanWorkflowWireContract.VisibleStatuses.WaitingForScopeDecision,
            OrderStatus.WRealizacji when towarIssueReported => OrderForemanWorkflowWireContract.VisibleStatuses.Paused,
            OrderStatus.WRealizacji when workflowState.BeforeApprovalState == ForemanApprovalState.Pending => OrderForemanWorkflowWireContract.VisibleStatuses.WaitingForCoordinatorApproval,
            OrderStatus.WRealizacji when workflowState.AfterStatus == ForemanWorkflowStepStatus.Submitted => OrderForemanWorkflowWireContract.VisibleStatuses.WaitingForCoordinatorApproval,
            OrderStatus.WRealizacji when IsReadyToStart(workflowState) => OrderForemanWorkflowWireContract.VisibleStatuses.ReadyToStart,
            OrderStatus.WRealizacji => OrderForemanWorkflowWireContract.VisibleStatuses.InProgress,
            OrderStatus.WystawianieFaktury
                or OrderStatus.FakturaWystawiona
                or OrderStatus.Zamkniete
                or OrderStatus.Odwolane => OrderForemanWorkflowWireContract.VisibleStatuses.Closed,
            _ => OrderForemanWorkflowWireContract.VisibleStatuses.ReadyToStart,
        };
    }

    internal static string ComputeCompletionState(string businessStatus, OrderForemanWorkflowState workflowState)
    {
        if (OrderStatusMapper.TryParse(businessStatus, out var status)
            && status is OrderStatus.WystawianieFaktury or OrderStatus.FakturaWystawiona or OrderStatus.Zamkniete or OrderStatus.Odwolane)
            return OrderForemanWorkflowWireContract.States.Done;
        if (workflowState.AfterStatus == ForemanWorkflowStepStatus.Confirmed && workflowState.CurrentStep == ForemanWorkflowStep.Done)
            return OrderForemanWorkflowWireContract.States.Done;
        if (IsReadyToStart(workflowState))
            return OrderForemanWorkflowWireContract.States.NotStarted;
        return OrderForemanWorkflowWireContract.States.InProgress;
    }

    internal static string BuildVisibleStatus(string rawForemanWorkflowStatus, string foremanCompletionState)
        => string.Equals(foremanCompletionState, OrderForemanWorkflowWireContract.States.Done, StringComparison.Ordinal)
            ? OrderForemanWorkflowWireContract.VisibleStatuses.Closed
            : rawForemanWorkflowStatus;

    private static bool IsReadyToStart(OrderForemanWorkflowState workflowState)
        => workflowState.BeforeStatus == ForemanWorkflowStepStatus.NotStarted
           && workflowState.DuringStatus == ForemanWorkflowStepStatus.NotStarted
           && workflowState.AfterStatus == ForemanWorkflowStepStatus.NotStarted
           && workflowState.BeforeApprovalState != ForemanApprovalState.Pending;
}
