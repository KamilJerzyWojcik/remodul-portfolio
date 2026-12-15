using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Application.Workflow;

public static class OrderForemanWorkflowWireMapper
{
    public static string ToWire(ForemanWorkflowStep step)
        => step switch
        {
            ForemanWorkflowStep.Before => OrderForemanWorkflowWireContract.Steps.Before,
            ForemanWorkflowStep.During => OrderForemanWorkflowWireContract.Steps.During,
            ForemanWorkflowStep.After => OrderForemanWorkflowWireContract.Steps.After,
            ForemanWorkflowStep.Done => OrderForemanWorkflowWireContract.Steps.Done,
            _ => throw new ArgumentOutOfRangeException(nameof(step), step, "Unsupported foreman workflow step."),
        };

    public static string ToWire(ForemanWorkflowStepStatus status)
        => status switch
        {
            ForemanWorkflowStepStatus.NotStarted => OrderForemanWorkflowWireContract.States.NotStarted,
            ForemanWorkflowStepStatus.InProgress => OrderForemanWorkflowWireContract.States.InProgress,
            ForemanWorkflowStepStatus.Submitted => OrderForemanWorkflowWireContract.States.Submitted,
            ForemanWorkflowStepStatus.Confirmed => OrderForemanWorkflowWireContract.States.Confirmed,
            _ => throw new ArgumentOutOfRangeException(nameof(status), status, "Unsupported foreman workflow step status."),
        };

    public static string ToWire(ForemanApprovalState state)
        => state switch
        {
            ForemanApprovalState.NotRequested => "not_requested",
            ForemanApprovalState.Pending => OrderForemanWorkflowWireContract.States.Pending,
            ForemanApprovalState.Approved => "approved",
            ForemanApprovalState.Rejected => "rejected",
            _ => throw new ArgumentOutOfRangeException(nameof(state), state, "Unsupported foreman approval state."),
        };

    public static string ToWire(ForemanDecision decision)
    {
        var wire = ForemanWorkflowVocabularyWireMapper.ToWire(decision);
        return string.IsNullOrEmpty(wire)
            ? throw new ArgumentOutOfRangeException(nameof(decision), decision, "Unsupported foreman decision.")
            : wire;
    }

    public static bool TryParseStep(string? value, out ForemanWorkflowStep step)
    {
        step = Normalize(value) switch
        {
            OrderForemanWorkflowWireContract.Steps.Before => ForemanWorkflowStep.Before,
            OrderForemanWorkflowWireContract.Steps.During => ForemanWorkflowStep.During,
            OrderForemanWorkflowWireContract.Steps.After => ForemanWorkflowStep.After,
            OrderForemanWorkflowWireContract.Steps.Done => ForemanWorkflowStep.Done,
            _ => default,
        };

        return Normalize(value) is
            OrderForemanWorkflowWireContract.Steps.Before or
            OrderForemanWorkflowWireContract.Steps.During or
            OrderForemanWorkflowWireContract.Steps.After or
            OrderForemanWorkflowWireContract.Steps.Done;
    }

    public static bool TryParseStepStatus(string? value, out ForemanWorkflowStepStatus status)
    {
        status = Normalize(value) switch
        {
            OrderForemanWorkflowWireContract.States.NotStarted => ForemanWorkflowStepStatus.NotStarted,
            OrderForemanWorkflowWireContract.States.InProgress => ForemanWorkflowStepStatus.InProgress,
            OrderForemanWorkflowWireContract.States.Submitted => ForemanWorkflowStepStatus.Submitted,
            OrderForemanWorkflowWireContract.States.Confirmed => ForemanWorkflowStepStatus.Confirmed,
            _ => default,
        };

        return Normalize(value) is
            OrderForemanWorkflowWireContract.States.NotStarted or
            OrderForemanWorkflowWireContract.States.InProgress or
            OrderForemanWorkflowWireContract.States.Submitted or
            OrderForemanWorkflowWireContract.States.Confirmed;
    }

    public static bool TryParseApprovalState(string? value, out ForemanApprovalState state)
    {
        state = Normalize(value) switch
        {
            "not_requested" => ForemanApprovalState.NotRequested,
            OrderForemanWorkflowWireContract.States.Pending => ForemanApprovalState.Pending,
            "approved" => ForemanApprovalState.Approved,
            "rejected" => ForemanApprovalState.Rejected,
            _ => default,
        };

        return Normalize(value) is "not_requested" or OrderForemanWorkflowWireContract.States.Pending or "approved" or "rejected";
    }

    public static bool TryParseDecision(string? value, out ForemanDecision decision)
        => ForemanWorkflowVocabularyWireMapper.TryParseDecision(value, out decision);

    private static string? Normalize(string? value)
        => string.IsNullOrWhiteSpace(value) ? null : value.Trim().ToLowerInvariant();
}
