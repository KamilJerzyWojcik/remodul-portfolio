using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.Workflow;
using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Application.UseCases.ForemanWorkflow;

internal static class ForemanMediaReplacementPolicy
{
    public static ForemanMediaContext? NormalizeEvidenceReplacementContext(string? context)
    {
        if (!ForemanWorkflowVocabularyWireMapper.TryParseMediaContext(context, out var mediaContext))
            return null;

        return mediaContext is ForemanMediaContext.Before or ForemanMediaContext.After
            ? mediaContext
            : null;
    }

    public static OrderForemanWorkflowState ApplyWorkflowState(
        OrderForemanWorkflowState workflowState,
        ForemanMediaContext mediaContext,
        IReadOnlyList<ForemanCompletedMediaSnapshot> activeCompletedMedia,
        string replacedMediaId,
        DateTimeOffset occurredAt)
    {
        if (mediaContext == ForemanMediaContext.Before)
        {
            workflowState = OrderForemanWorkflowStateMachine.ApplyBeforeMediaCompleted(workflowState, occurredAt);
            var remainingBeforeCount = activeCompletedMedia.Count(
                item => string.Equals(item.Context, ForemanWorkflowVocabularyWireMapper.ToWire(ForemanMediaContext.Before), StringComparison.OrdinalIgnoreCase)
                        && !string.Equals(item.MediaId, replacedMediaId, StringComparison.Ordinal)) + 1;
            return OrderForemanWorkflowStateMachine.ApplyBeforeMediaArchived(workflowState, remainingBeforeCount, occurredAt);
        }

        if (mediaContext == ForemanMediaContext.After)
        {
            workflowState = OrderForemanWorkflowStateMachine.ApplyAfterMediaCompleted(workflowState, occurredAt);
            var remainingAfterCount = activeCompletedMedia.Count(
                item => string.Equals(item.Context, ForemanWorkflowVocabularyWireMapper.ToWire(ForemanMediaContext.After), StringComparison.OrdinalIgnoreCase)
                        && !string.Equals(item.MediaId, replacedMediaId, StringComparison.Ordinal)) + 1;
            return OrderForemanWorkflowStateMachine.ApplyAfterMediaArchived(workflowState, remainingAfterCount, occurredAt);
        }

        return workflowState;
    }
}
