using Remodul.Orders.Application.Workflow;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

internal sealed record OrderForemanWorkflowStatePersistenceRead(
    OrderForemanWorkflowState State,
    bool NeedsRepair);

internal static class OrderForemanWorkflowStatePersistenceMapper
{
    public static OrderForemanWorkflowStatePersistenceRead FromEntity(OrderV2ForemanWorkflowStateEntity entity)
    {
        var needsRepair = false;
        var currentStep = ParseStep(entity.CurrentStep, ForemanWorkflowStep.Before, ref needsRepair);
        var beforeStatus = ParseStatus(entity.BeforeStatus, ForemanWorkflowStepStatus.NotStarted, ref needsRepair);
        var duringStatus = ParseStatus(entity.DuringStatus, ForemanWorkflowStepStatus.NotStarted, ref needsRepair);
        var afterStatus = ParseStatus(entity.AfterStatus, ForemanWorkflowStepStatus.NotStarted, ref needsRepair);
        var beforeApprovalState = ParseApprovalState(entity.BeforeApprovalState, ForemanApprovalState.NotRequested, ref needsRepair);
        var beforeApprovedByRole = ParseRole(entity.BeforeApprovedByRole, ref needsRepair);

        var state = new OrderForemanWorkflowState(
            entity.Version,
            currentStep,
            beforeStatus,
            duringStatus,
            afterStatus,
            beforeApprovalState,
            entity.BeforeSubmittedAt,
            beforeApprovedByRole,
            entity.BeforeApprovedAt);

        return new OrderForemanWorkflowStatePersistenceRead(state, needsRepair);
    }

    public static void ApplyToEntity(OrderV2ForemanWorkflowStateEntity entity, OrderForemanWorkflowState state)
    {
        entity.Version = state.Version;
        entity.CurrentStep = OrderForemanWorkflowWireMapper.ToWire(state.CurrentStep);
        entity.BeforeStatus = OrderForemanWorkflowWireMapper.ToWire(state.BeforeStatus);
        entity.DuringStatus = OrderForemanWorkflowWireMapper.ToWire(state.DuringStatus);
        entity.AfterStatus = OrderForemanWorkflowWireMapper.ToWire(state.AfterStatus);
        entity.BeforeApprovalState = OrderForemanWorkflowWireMapper.ToWire(state.BeforeApprovalState);
        entity.BeforeSubmittedAt = state.BeforeSubmittedAt;
        entity.BeforeApprovedByRole = state.BeforeApprovedByRole.HasValue
            ? OrdersRoleMapper.ToWire(state.BeforeApprovedByRole.Value)
            : null;
        entity.BeforeApprovedAt = state.BeforeApprovedAt;
    }

    private static ForemanWorkflowStep ParseStep(
        string? value,
        ForemanWorkflowStep fallback,
        ref bool needsRepair)
    {
        if (OrderForemanWorkflowWireMapper.TryParseStep(value, out var step))
            return step;

        needsRepair = true;
        return fallback;
    }

    private static ForemanWorkflowStepStatus ParseStatus(
        string? value,
        ForemanWorkflowStepStatus fallback,
        ref bool needsRepair)
    {
        if (OrderForemanWorkflowWireMapper.TryParseStepStatus(value, out var status))
            return status;

        needsRepair = true;
        return fallback;
    }

    private static ForemanApprovalState ParseApprovalState(
        string? value,
        ForemanApprovalState fallback,
        ref bool needsRepair)
    {
        if (OrderForemanWorkflowWireMapper.TryParseApprovalState(value, out var state))
            return state;

        needsRepair = true;
        return fallback;
    }

    private static OrdersRole? ParseRole(string? value, ref bool needsRepair)
    {
        if (string.IsNullOrWhiteSpace(value))
            return null;

        if (OrdersRoleMapper.TryParse(value, out var role))
            return role;

        needsRepair = true;
        return null;
    }
}
