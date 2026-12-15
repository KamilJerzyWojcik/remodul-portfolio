using Remodul.Orders.Domain.Orders.Policies;
using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Domain.Orders;

public sealed class OrderAggregate
{
    public OrderAggregate(
        Guid id,
        OrderStatus businessStatus,
        OrderFormStage formStage,
        bool exceptionMode,
        bool penalty72hApplied)
    {
        Id = id;
        BusinessStatus = businessStatus;
        FormStage = formStage;
        ExceptionMode = exceptionMode;
        Penalty72hApplied = penalty72hApplied;
    }

    public Guid Id { get; }
    public OrderStatus BusinessStatus { get; private set; }
    public OrderFormStage FormStage { get; private set; }
    public bool ExceptionMode { get; }
    public bool Penalty72hApplied { get; private set; }

    public bool TryTransition(
        OrdersRole actorRole,
        OrderTransitionAction action,
        bool canApplyPenalty,
        OrderExecutionReadiness readiness,
        out OrderTransitionOutcome? outcome,
        out OrderDomainValidationError? error)
    {
        outcome = null;
        error = null;

        if (!OrdersWorkflowRules.HasTransitionPermission(actorRole, action))
        {
            error = OrderDomainValidationError.Forbidden("orders", $"transition:{OrderTransitionActionMapper.ToWire(action)}", OrdersRoleMapper.ToWire(actorRole));
            return false;
        }

        if (!OrdersWorkflowRules.CanTransition(BusinessStatus, action))
        {
            error = OrderDomainValidationError.Conflict("VALIDATION_TRANSITION_NOT_ALLOWED");
            return false;
        }

        var readinessValidation = OrderExecutionReadinessPolicy.Validate(action, FormStage, readiness);
        if (!readinessValidation.IsValid)
        {
            error = readinessValidation.Error;
            return false;
        }

        if (!OrderWorkflowTransitionEngine.TryApply(BusinessStatus, action, canApplyPenalty, out var transition))
        {
            error = OrderDomainValidationError.Conflict("VALIDATION_TRANSITION_NOT_ALLOWED");
            return false;
        }

        BusinessStatus = transition!.NewStatus;
        if (transition.NewFormStage.HasValue)
            FormStage = transition.NewFormStage.Value;
        if (transition.ShouldApplyPenalty)
            Penalty72hApplied = true;

        outcome = new OrderTransitionOutcome(
            NewStatus: BusinessStatus,
            NewFormStage: FormStage,
            Penalty72hApplied: Penalty72hApplied,
            Events: transition.Events);

        return true;
    }

    public bool TryDecideException(
        OrdersRole actorRole,
        bool tenantInScope,
        bool alreadyDecided,
        OrderExceptionDecision decision,
        out OrderExceptionOutcome? outcome,
        out OrderDomainValidationError? error)
    {
        outcome = null;
        error = null;

        var exceptionValidation = OrderExceptionPolicy.ValidateDecision(this, actorRole, tenantInScope, alreadyDecided);
        if (!exceptionValidation.IsValid)
        {
            error = exceptionValidation.Error;
            return false;
        }

        if (decision == OrderExceptionDecision.Rejected)
            BusinessStatus = OrderStatus.Odwolane;

        var eventType = decision == OrderExceptionDecision.Approved
            ? OrdersHistoryEventType.ExceptionApprovedByCoordinator
            : OrdersHistoryEventType.ExceptionRejectedByCoordinator;

        outcome = new OrderExceptionOutcome(
            Decision: decision,
            NewStatus: BusinessStatus,
            EventType: eventType);

        return true;
    }
}

public sealed record OrderTransitionOutcome(
    OrderStatus NewStatus,
    OrderFormStage NewFormStage,
    bool Penalty72hApplied,
    IReadOnlyList<OrdersHistoryEventType> Events);

public sealed record OrderExceptionOutcome(
    OrderExceptionDecision Decision,
    OrderStatus NewStatus,
    OrdersHistoryEventType EventType);

public sealed record OrderDomainFieldError(string Field, string Message);

public sealed record OrderDomainValidationError(string Code, IReadOnlyList<OrderDomainFieldError> FieldErrors)
{
    public static OrderDomainValidationError Conflict(string code)
        => new(code, []);

    public static OrderDomainValidationError Forbidden(string resource, string action, string role)
        => new(
            "PERMISSION_DENIED",
            [
                new OrderDomainFieldError("resource", resource),
                new OrderDomainFieldError("action", action),
                new OrderDomainFieldError("role", role),
            ]);
}

public readonly record struct OrderDomainValidationResult(bool IsValid, OrderDomainValidationError? Error)
{
    public static OrderDomainValidationResult Success() => new(true, null);
    public static OrderDomainValidationResult Failure(OrderDomainValidationError error) => new(false, error);
}
