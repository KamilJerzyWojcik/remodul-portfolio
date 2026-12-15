using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Domain.UnitTests;

public sealed class OrderWorkflowTransitionEngineTests
{
    [Fact]
    public void SubmitMinimumData_sets_expected_state_and_event()
    {
        var ok = OrderWorkflowTransitionEngine.TryApply(
            OrderStatus.Draft,
            OrderTransitionAction.SubmitMinimumData,
            canApplyPenalty: false,
            out var result);

        Assert.True(ok);
        Assert.NotNull(result);
        Assert.Equal(OrderStatus.DoUzupelnienia, result!.NewStatus);
        Assert.Equal(OrderFormStage.ZbieranieInformacji, result.NewFormStage);
        Assert.Contains(OrdersHistoryEventType.OrderSubmitted, result.Events);
    }

    [Fact]
    public void CancelOrder_includes_penalty_event_when_penalty_allowed()
    {
        var ok = OrderWorkflowTransitionEngine.TryApply(
            OrderStatus.Gotowe72h,
            OrderTransitionAction.CancelOrder,
            canApplyPenalty: true,
            out var result);

        Assert.True(ok);
        Assert.NotNull(result);
        Assert.True(result!.ShouldApplyPenalty);
        Assert.Equal(OrderStatus.Odwolane, result.NewStatus);
        Assert.Equal(
            [OrdersHistoryEventType.Penalty72hApplied, OrdersHistoryEventType.OrderCancelled],
            result.Events);
    }

    [Fact]
    public void ApplyPenalty72h_is_rejected_when_penalty_not_allowed()
    {
        var ok = OrderWorkflowTransitionEngine.TryApply(
            OrderStatus.DoUzupelnienia,
            OrderTransitionAction.ApplyPenalty72h,
            canApplyPenalty: false,
            out var result);

        Assert.False(ok);
        Assert.Null(result);
    }
}
