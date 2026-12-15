using Remodul.Orders.Application.Workflow;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;
using Remodul.Orders.Infrastructure.Persistence;

namespace Remodul.Api.UnitTests;

public sealed class OrderForemanWorkflowStatePersistenceMapperTests
{
    [Fact]
    public void FromEntity_repairs_unknown_legacy_values_at_infrastructure_boundary()
    {
        var entity = new OrderV2ForemanWorkflowStateEntity
        {
            OrderId = Guid.NewGuid(),
            Version = 12,
            CurrentStep = "legacy-step",
            BeforeStatus = "legacy-before",
            DuringStatus = "legacy-during",
            AfterStatus = "legacy-after",
            BeforeApprovalState = "legacy-approval",
            BeforeSubmittedAt = new DateTimeOffset(2026, 03, 05, 9, 5, 0, TimeSpan.Zero),
            BeforeApprovedByRole = "legacy-role",
            BeforeApprovedAt = new DateTimeOffset(2026, 03, 05, 9, 10, 0, TimeSpan.Zero),
        };

        var result = OrderForemanWorkflowStatePersistenceMapper.FromEntity(entity);

        Assert.True(result.NeedsRepair);
        Assert.Equal(12, result.State.Version);
        Assert.Equal(ForemanWorkflowStep.Before, result.State.CurrentStep);
        Assert.Equal(ForemanWorkflowStepStatus.NotStarted, result.State.BeforeStatus);
        Assert.Equal(ForemanWorkflowStepStatus.NotStarted, result.State.DuringStatus);
        Assert.Equal(ForemanWorkflowStepStatus.NotStarted, result.State.AfterStatus);
        Assert.Equal(ForemanApprovalState.NotRequested, result.State.BeforeApprovalState);
        Assert.Null(result.State.BeforeApprovedByRole);
    }

    [Fact]
    public void ToEntity_writes_canonical_wire_values_without_changing_contract()
    {
        var entity = new OrderV2ForemanWorkflowStateEntity
        {
            OrderId = Guid.NewGuid(),
            CreatedAt = new DateTimeOffset(2026, 03, 05, 9, 0, 0, TimeSpan.Zero),
            UpdatedAt = new DateTimeOffset(2026, 03, 05, 9, 0, 0, TimeSpan.Zero),
        };
        var state = new OrderForemanWorkflowState(
            Version: 3,
            CurrentStep: ForemanWorkflowStep.During,
            BeforeStatus: ForemanWorkflowStepStatus.Confirmed,
            DuringStatus: ForemanWorkflowStepStatus.InProgress,
            AfterStatus: ForemanWorkflowStepStatus.NotStarted,
            BeforeApprovalState: ForemanApprovalState.Approved,
            BeforeSubmittedAt: new DateTimeOffset(2026, 03, 05, 9, 5, 0, TimeSpan.Zero),
            BeforeApprovedByRole: OrdersRole.Koordynator,
            BeforeApprovedAt: new DateTimeOffset(2026, 03, 05, 9, 10, 0, TimeSpan.Zero));

        OrderForemanWorkflowStatePersistenceMapper.ApplyToEntity(entity, state);

        Assert.Equal(3, entity.Version);
        Assert.Equal(OrderForemanWorkflowWireContract.Steps.During, entity.CurrentStep);
        Assert.Equal(OrderForemanWorkflowWireContract.States.Confirmed, entity.BeforeStatus);
        Assert.Equal(OrderForemanWorkflowWireContract.States.InProgress, entity.DuringStatus);
        Assert.Equal(OrderForemanWorkflowWireContract.States.NotStarted, entity.AfterStatus);
        Assert.Equal("approved", entity.BeforeApprovalState);
        Assert.Equal("Koordynator", entity.BeforeApprovedByRole);
    }

    [Fact]
    public void Backfill_keeps_legacy_missing_decision_fallback_at_infrastructure_boundary()
    {
        var occurredAt = new DateTimeOffset(2026, 03, 05, 9, 0, 0, TimeSpan.Zero);
        var history = new[]
        {
            new OrderV2HistoryEntryEntity
            {
                Id = Guid.NewGuid(),
                OrderId = Guid.NewGuid(),
                EventType = ForemanHistoryEventKindPersistenceMapper.ToWire(ForemanHistoryEventKind.BeforeSubmitted),
                ActorRole = "Podwykonawca",
                OccurredAt = occurredAt,
                PayloadJson = "{}",
            },
            new OrderV2HistoryEntryEntity
            {
                Id = Guid.NewGuid(),
                OrderId = Guid.NewGuid(),
                EventType = ForemanHistoryEventKindPersistenceMapper.ToWire(ForemanHistoryEventKind.BeforePartnerDecided),
                ActorRole = "Koordynator",
                OccurredAt = occurredAt.AddMinutes(5),
                PayloadJson = "{}",
            },
        };

        var state = OrderForemanWorkflowStateStore.Backfill(OrderStatusMapper.ToWire(OrderStatus.WRealizacji), history);

        Assert.Equal(ForemanWorkflowStep.During, state.CurrentStep);
        Assert.Equal(ForemanWorkflowStepStatus.Confirmed, state.BeforeStatus);
        Assert.Equal(ForemanApprovalState.Approved, state.BeforeApprovalState);
        Assert.Equal(OrdersRole.Koordynator, state.BeforeApprovedByRole);
    }
}
