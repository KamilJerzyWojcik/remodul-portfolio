using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Domain.UnitTests;

public sealed class OrdersAdditionalTypedContractsTests
{
    [Fact]
    public void Decision_mapper_supports_all_known_wire_values()
    {
        Assert.True(OrderExceptionDecisionMapper.TryParse("Approved", out var approved));
        Assert.Equal(OrderExceptionDecision.Approved, approved);
        Assert.Equal("Approved", OrderExceptionDecisionMapper.ToWire(approved));

        Assert.True(OrderExceptionDecisionMapper.TryParse("Rejected", out var rejected));
        Assert.Equal(OrderExceptionDecision.Rejected, rejected);
        Assert.Equal("Rejected", OrderExceptionDecisionMapper.ToWire(rejected));
    }

    [Fact]
    public void Crew_status_mapper_supports_all_known_wire_values()
    {
        Assert.True(OrderCrewStatusMapper.TryParse("Pending", out var pending));
        Assert.Equal(OrderCrewStatus.Pending, pending);
        Assert.Equal("Pending", OrderCrewStatusMapper.ToWire(pending));

        Assert.True(OrderCrewStatusMapper.TryParse("Completed", out var completed));
        Assert.Equal(OrderCrewStatus.Completed, completed);
        Assert.Equal("Completed", OrderCrewStatusMapper.ToWire(completed));
    }

    [Fact]
    public void History_event_mapper_supports_known_wire_values()
    {
        Assert.True(OrdersHistoryEventTypeMapper.TryParse("OrderCreated", out var created));
        Assert.Equal(OrdersHistoryEventType.OrderCreated, created);
        Assert.Equal("OrderCreated", OrdersHistoryEventTypeMapper.ToWire(created));

        Assert.True(OrdersHistoryEventTypeMapper.TryParse("CrewCompletedBySubcontractor", out var crewCompleted));
        Assert.Equal(OrdersHistoryEventType.CrewCompletedBySubcontractor, crewCompleted);
        Assert.Equal("CrewCompletedBySubcontractor", OrdersHistoryEventTypeMapper.ToWire(crewCompleted));
    }

    [Fact]
    public void Typed_requires_action_supports_crew_status()
    {
        Assert.True(OrdersWorkflowRules.ComputeRequiresAction(OrdersRole.Podwykonawca, OrderStatus.WRealizacji, OrderCrewStatus.Pending));
        Assert.False(OrdersWorkflowRules.ComputeRequiresAction(OrdersRole.Podwykonawca, OrderStatus.WRealizacji, OrderCrewStatus.Completed));
    }

}
