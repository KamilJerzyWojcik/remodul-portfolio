using Remodul.Orders.Application.Workflow;
using Remodul.Orders.Domain.Workflow;

namespace Remodul.Api.UnitTests;

public sealed class OrderForemanWorkflowWireMapperTests
{
    [Theory]
    [InlineData("before", ForemanWorkflowStep.Before)]
    [InlineData("during", ForemanWorkflowStep.During)]
    [InlineData("after", ForemanWorkflowStep.After)]
    [InlineData("done", ForemanWorkflowStep.Done)]
    public void Steps_round_trip_without_changing_public_wire_values(string wire, ForemanWorkflowStep expected)
    {
        Assert.True(OrderForemanWorkflowWireMapper.TryParseStep(wire, out var parsed));
        Assert.Equal(expected, parsed);
        Assert.Equal(wire, OrderForemanWorkflowWireMapper.ToWire(parsed));
    }

    [Theory]
    [InlineData("not_started", ForemanWorkflowStepStatus.NotStarted)]
    [InlineData("in_progress", ForemanWorkflowStepStatus.InProgress)]
    [InlineData("submitted", ForemanWorkflowStepStatus.Submitted)]
    [InlineData("confirmed", ForemanWorkflowStepStatus.Confirmed)]
    public void Step_statuses_round_trip_without_changing_public_wire_values(string wire, ForemanWorkflowStepStatus expected)
    {
        Assert.True(OrderForemanWorkflowWireMapper.TryParseStepStatus(wire, out var parsed));
        Assert.Equal(expected, parsed);
        Assert.Equal(wire, OrderForemanWorkflowWireMapper.ToWire(parsed));
    }

    [Theory]
    [InlineData("not_requested", ForemanApprovalState.NotRequested)]
    [InlineData("pending", ForemanApprovalState.Pending)]
    [InlineData("approved", ForemanApprovalState.Approved)]
    [InlineData("rejected", ForemanApprovalState.Rejected)]
    public void Approval_states_round_trip_without_changing_public_wire_values(string wire, ForemanApprovalState expected)
    {
        Assert.True(OrderForemanWorkflowWireMapper.TryParseApprovalState(wire, out var parsed));
        Assert.Equal(expected, parsed);
        Assert.Equal(wire, OrderForemanWorkflowWireMapper.ToWire(parsed));
    }

    [Theory]
    [InlineData("approved", ForemanDecision.Approved)]
    [InlineData("rejected", ForemanDecision.Rejected)]
    public void Decisions_round_trip_without_changing_public_wire_values(string wire, ForemanDecision expected)
    {
        Assert.True(OrderForemanWorkflowWireMapper.TryParseDecision(wire, out var parsed));
        Assert.Equal(expected, parsed);
        Assert.Equal(wire, OrderForemanWorkflowWireMapper.ToWire(parsed));
    }

    [Fact]
    public void Unknown_wire_values_are_rejected_instead_of_defaulting_inside_application()
    {
        Assert.False(OrderForemanWorkflowWireMapper.TryParseStep("unknown", out _));
        Assert.False(OrderForemanWorkflowWireMapper.TryParseStepStatus("unknown", out _));
        Assert.False(OrderForemanWorkflowWireMapper.TryParseApprovalState("unknown", out _));
        Assert.False(OrderForemanWorkflowWireMapper.TryParseDecision("unknown", out _));
    }

    [Fact]
    public void Unknown_decision_enum_fails_fast_instead_of_emitting_empty_wire_value()
        => Assert.Throws<ArgumentOutOfRangeException>(
            () => OrderForemanWorkflowWireMapper.ToWire((ForemanDecision)999));
}
