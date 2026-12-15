using Remodul.Orders.Application.Workflow;
using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Domain.UnitTests;

public sealed class OrdersTypedWorkflowContractTests
{
    [Fact]
    public void Typed_workflow_mappers_keep_wire_values_for_known_stage_role_action_and_status()
    {
        Assert.True(OrderFormStageMapper.TryParse("Inicjalizacja", out var stage));
        Assert.Equal("Inicjalizacja", OrderFormStageMapper.ToWire(stage));

        Assert.True(OrdersRoleMapper.TryParse("Specjalista", out var role));
        Assert.Equal("Specjalista", OrdersRoleMapper.ToWire(role));

        Assert.True(OrderTransitionActionMapper.TryParse("SubmitMinimumData", out var action));
        Assert.Equal("SubmitMinimumData", OrderTransitionActionMapper.ToWire(action));

        Assert.True(OrderStatusMapper.TryParse("Draft", out var status));
        Assert.Equal("Draft", OrderStatusMapper.ToWire(status));
    }

    [Fact]
    public void Typed_workflow_mappers_reject_unknown_values()
    {
        Assert.False(OrderFormStageMapper.TryParse("UnsupportedStage", out _));
        Assert.False(OrdersRoleMapper.TryParse("UnknownRole", out _));
        Assert.False(OrderTransitionActionMapper.TryParse("UnsupportedAction", out _));
        Assert.False(OrderStatusMapper.TryParse("UnknownStatus", out _));
    }

    [Fact]
    public void Workflow_facade_preserves_legacy_string_behavior_for_permissions_and_transitions()
    {
        Assert.Equal("Inicjalizacja", OrdersWorkflowFacade.NormalizeFormStage("Inicjalizacja"));
        Assert.Null(OrdersWorkflowFacade.NormalizeFormStage("Unsupported"));

        Assert.True(OrdersWorkflowFacade.HasTransitionPermission("Koordynator", "StartExecution"));
        Assert.False(OrdersWorkflowFacade.HasTransitionPermission("Pracownik", "CancelOrder"));

        Assert.True(OrdersWorkflowFacade.CanTransition("Draft", "SubmitMinimumData"));
        Assert.False(OrdersWorkflowFacade.CanTransition("Zamkniete", "CancelOrder"));
    }
}
