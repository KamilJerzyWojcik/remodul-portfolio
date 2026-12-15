using Remodul.Orders.Domain.Orders;
using Remodul.Orders.Domain.Orders.Policies;
using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Domain.UnitTests;

public sealed class OrderAggregatePoliciesTests
{
    [Fact]
    public void Transition_to_execution_requires_complete_readiness()
    {
        var aggregate = new OrderAggregate(
            Guid.NewGuid(),
            OrderStatus.Gotowe72h,
            OrderFormStage.ZbieranieInformacji,
            exceptionMode: false,
            penalty72hApplied: false);

        var ok = aggregate.TryTransition(
            OrdersRole.Koordynator,
            OrderTransitionAction.StartExecution,
            canApplyPenalty: false,
            new OrderExecutionReadiness(
                SpecialistDataCollectionComplete: true,
                CoordinatorDataCollectionComplete: false,
                WorkDocumentationUploaded: false,
                ModernizationProtocolApproved: false),
            out _,
            out var error);

        Assert.False(ok);
        Assert.NotNull(error);
        Assert.Equal("VALIDATION_TRANSITION_NOT_ALLOWED", error!.Code);
    }

    [Fact]
    public void Transition_marks_penalty_when_rule_allows_it()
    {
        var aggregate = new OrderAggregate(
            Guid.NewGuid(),
            OrderStatus.DoUzupelnienia,
            OrderFormStage.ZbieranieInformacji,
            exceptionMode: false,
            penalty72hApplied: false);

        var ok = aggregate.TryTransition(
            OrdersRole.Specjalista,
            OrderTransitionAction.ApplyPenalty72h,
            canApplyPenalty: true,
            new OrderExecutionReadiness(false, false, false, false),
            out var outcome,
            out var error);

        Assert.True(ok);
        Assert.Null(error);
        Assert.NotNull(outcome);
        Assert.Equal(OrderStatus.Kara72h, outcome!.NewStatus);
        Assert.True(outcome.Penalty72hApplied);
        Assert.Contains(OrdersHistoryEventType.Penalty72hApplied, outcome.Events);
    }

    [Fact]
    public void Mark_execution_done_requires_approved_modernization_protocol()
    {
        var aggregate = new OrderAggregate(
            Guid.NewGuid(),
            OrderStatus.WRealizacji,
            OrderFormStage.WRealizacji,
            exceptionMode: false,
            penalty72hApplied: false);

        var ok = aggregate.TryTransition(
            OrdersRole.Koordynator,
            OrderTransitionAction.MarkExecutionDone,
            canApplyPenalty: false,
            new OrderExecutionReadiness(
                SpecialistDataCollectionComplete: true,
                CoordinatorDataCollectionComplete: true,
                WorkDocumentationUploaded: true,
                ModernizationProtocolApproved: false),
            out _,
            out var error);

        Assert.False(ok);
        Assert.NotNull(error);
        Assert.Equal("VALIDATION_REQUIRED_FIELD", error!.Code);
        Assert.Contains(error.FieldErrors, fieldError => fieldError.Field == "modernizationProtocolReviewStatus");
    }

    [Fact]
    public void Mark_execution_done_succeeds_after_work_documentation_and_modernization_protocol_are_ready()
    {
        var aggregate = new OrderAggregate(
            Guid.NewGuid(),
            OrderStatus.WRealizacji,
            OrderFormStage.WRealizacji,
            exceptionMode: false,
            penalty72hApplied: false);

        var ok = aggregate.TryTransition(
            OrdersRole.Koordynator,
            OrderTransitionAction.MarkExecutionDone,
            canApplyPenalty: false,
            new OrderExecutionReadiness(
                SpecialistDataCollectionComplete: true,
                CoordinatorDataCollectionComplete: true,
                WorkDocumentationUploaded: true,
                ModernizationProtocolApproved: true),
            out var outcome,
            out var error);

        Assert.True(ok);
        Assert.Null(error);
        Assert.NotNull(outcome);
        Assert.Equal(OrderStatus.WystawianieFaktury, outcome!.NewStatus);
        Assert.Contains(OrdersHistoryEventType.ExecutionMarkedDone, outcome.Events);
    }

    [Fact]
    public void Rejected_exception_moves_order_to_cancelled_status()
    {
        var aggregate = new OrderAggregate(
            Guid.NewGuid(),
            OrderStatus.Gotowe72h,
            OrderFormStage.ZbieranieInformacji,
            exceptionMode: true,
            penalty72hApplied: false);

        var ok = aggregate.TryDecideException(
            OrdersRole.Koordynator,
            tenantInScope: true,
            alreadyDecided: false,
            OrderExceptionDecision.Rejected,
            out var outcome,
            out var error);

        Assert.True(ok);
        Assert.Null(error);
        Assert.NotNull(outcome);
        Assert.Equal(OrderStatus.Odwolane, outcome!.NewStatus);
        Assert.Equal(OrdersHistoryEventType.ExceptionRejectedByCoordinator, outcome.EventType);
    }

    [Fact]
    public void Non_coordinator_cannot_decide_exception()
    {
        var aggregate = new OrderAggregate(
            Guid.NewGuid(),
            OrderStatus.Gotowe72h,
            OrderFormStage.ZbieranieInformacji,
            exceptionMode: true,
            penalty72hApplied: false);

        var ok = aggregate.TryDecideException(
            OrdersRole.Specjalista,
            tenantInScope: true,
            alreadyDecided: false,
            OrderExceptionDecision.Approved,
            out _,
            out var error);

        Assert.False(ok);
        Assert.NotNull(error);
        Assert.Equal("PERMISSION_DENIED", error!.Code);
    }

    [Fact]
    public void Stage_policy_enforces_editor_roles()
    {
        Assert.True(OrderStageDataPolicy.CanEditStage(OrdersRole.Specjalista, OrderFormStage.Inicjalizacja));
        Assert.False(OrderStageDataPolicy.CanEditStage(OrdersRole.Podwykonawca, OrderFormStage.Inicjalizacja));
        Assert.True(OrderStageDataPolicy.CanEditStage(OrdersRole.Koordynator, OrderFormStage.WRealizacji));
        Assert.False(OrderStageDataPolicy.CanEditStage(OrdersRole.Specjalista, OrderFormStage.WRealizacji));
    }
}
