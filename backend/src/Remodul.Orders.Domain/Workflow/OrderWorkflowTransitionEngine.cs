using System.Diagnostics.CodeAnalysis;

namespace Remodul.Orders.Domain.Workflow;

public static class OrderWorkflowTransitionEngine
{
    public static bool TryApply(
        OrderStatus currentStatus,
        OrderTransitionAction action,
        bool canApplyPenalty,
        [NotNullWhen(true)] out OrderWorkflowTransitionResult? result)
    {
        result = action switch
        {
            OrderTransitionAction.SubmitMinimumData => new(
                NewStatus: OrderStatus.DoUzupelnienia,
                NewFormStage: OrderFormStage.ZbieranieInformacji,
                ShouldApplyPenalty: false,
                Events:
                [
                    OrdersHistoryEventType.OrderSubmitted,
                ]),

            OrderTransitionAction.CompleteTechnicalDataBefore72h => new(
                NewStatus: OrderStatus.Gotowe72h,
                NewFormStage: null,
                ShouldApplyPenalty: false,
                Events: []),

            OrderTransitionAction.ApplyPenalty72h when canApplyPenalty => new(
                NewStatus: OrderStatus.Kara72h,
                NewFormStage: null,
                ShouldApplyPenalty: true,
                Events:
                [
                    OrdersHistoryEventType.Penalty72hApplied,
                ]),

            // This enters the execution business phase on the order.
            // It does not, by itself, mean that the foreman should see step DURING as unlocked.
            OrderTransitionAction.StartExecution => new(
                NewStatus: OrderStatus.WRealizacji,
                NewFormStage: OrderFormStage.WRealizacji,
                ShouldApplyPenalty: false,
                Events:
                [
                    OrdersHistoryEventType.ExecutionStarted,
                ]),

            OrderTransitionAction.MarkExecutionDone => new(
                NewStatus: OrderStatus.WystawianieFaktury,
                NewFormStage: OrderFormStage.WystawianieFaktury,
                ShouldApplyPenalty: false,
                Events:
                [
                    OrdersHistoryEventType.ExecutionMarkedDone,
                ]),

            OrderTransitionAction.MarkInvoiceIssued => new(
                NewStatus: OrderStatus.FakturaWystawiona,
                NewFormStage: null,
                ShouldApplyPenalty: false,
                Events:
                [
                    OrdersHistoryEventType.InvoiceMarkedIssued,
                ]),

            OrderTransitionAction.CloseOrder => new(
                NewStatus: OrderStatus.Zamkniete,
                NewFormStage: null,
                ShouldApplyPenalty: false,
                Events:
                [
                    OrdersHistoryEventType.OrderClosed,
                ]),

            OrderTransitionAction.CancelOrder => new(
                NewStatus: OrderStatus.Odwolane,
                NewFormStage: null,
                ShouldApplyPenalty: canApplyPenalty,
                Events: canApplyPenalty
                    ? [OrdersHistoryEventType.Penalty72hApplied, OrdersHistoryEventType.OrderCancelled]
                    : [OrdersHistoryEventType.OrderCancelled]),

            _ => default,
        };

        return result is not null;
    }
}

public sealed record OrderWorkflowTransitionResult(
    OrderStatus NewStatus,
    OrderFormStage? NewFormStage,
    bool ShouldApplyPenalty,
    IReadOnlyList<OrdersHistoryEventType> Events);
