using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence.Orders.Configurations;

internal sealed class OrderV2HistoryEntryEntityConfiguration : IEntityTypeConfiguration<OrderV2HistoryEntryEntity>
{
    public void Configure(EntityTypeBuilder<OrderV2HistoryEntryEntity> orderV2History)
    {
        orderV2History.ToTable("history", "orders");
        orderV2History.HasKey(x => x.Id);
        orderV2History.HasIndex(x => new { x.OrderId, x.OccurredAt });
        orderV2History.HasIndex(x => new { x.OrderId, x.EventType, x.MutationId });
        orderV2History.HasIndex(x => new { x.OrderId, x.EventType, x.MediaId, x.OccurredAt });
        orderV2History.HasIndex(x => new { x.OrderId, x.EventType, x.RequestId });
        orderV2History.HasIndex(x => new { x.OrderId, x.EventType, x.ObjectId });
        orderV2History.Property(x => x.OccurredAt).IsRequired();
        orderV2History.Property(x => x.EventType).HasMaxLength(120).IsRequired();
        orderV2History.Property(x => x.ActorRole).HasMaxLength(64).IsRequired();
        orderV2History.Property(x => x.MutationId).HasMaxLength(100);
        orderV2History.Property(x => x.MediaId).HasMaxLength(100);
        orderV2History.Property(x => x.RequestId).HasMaxLength(100);
        orderV2History.Property(x => x.SyncRefId).HasMaxLength(100);
        orderV2History.Property(x => x.ObjectId).HasMaxLength(100);

        orderV2History
            .HasOne<OrderV2OrderEntity>()
            .WithMany()
            .HasForeignKey(x => x.OrderId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}

internal sealed class OrderV2ForemanMutationLogEntityConfiguration : IEntityTypeConfiguration<OrderV2ForemanMutationLogEntity>
{
    public void Configure(EntityTypeBuilder<OrderV2ForemanMutationLogEntity> orderV2ForemanMutationLog)
    {
        orderV2ForemanMutationLog.ToTable("foreman_mutation_log", "orders");
        orderV2ForemanMutationLog.HasKey(x => x.Id);
        orderV2ForemanMutationLog.HasIndex(x => new { x.OrderId, x.EventType, x.MutationId }).IsUnique();
        orderV2ForemanMutationLog.HasIndex(x => x.HistoryEntryId);
        orderV2ForemanMutationLog.Property(x => x.EventType).HasMaxLength(120).IsRequired();
        orderV2ForemanMutationLog.Property(x => x.MutationId).HasMaxLength(100).IsRequired();
        orderV2ForemanMutationLog.Property(x => x.OccurredAt).IsRequired();

        orderV2ForemanMutationLog
            .HasOne<OrderV2OrderEntity>()
            .WithMany()
            .HasForeignKey(x => x.OrderId)
            .OnDelete(DeleteBehavior.Restrict);

        orderV2ForemanMutationLog
            .HasOne<OrderV2HistoryEntryEntity>()
            .WithMany()
            .HasForeignKey(x => x.HistoryEntryId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}

internal sealed class OrderV2ForemanWorkflowStateEntityConfiguration : IEntityTypeConfiguration<OrderV2ForemanWorkflowStateEntity>
{
    public void Configure(EntityTypeBuilder<OrderV2ForemanWorkflowStateEntity> orderV2ForemanWorkflowStates)
    {
        orderV2ForemanWorkflowStates.ToTable(
            "foreman_workflow_states",
            "orders",
            t =>
            {
                t.HasCheckConstraint(
                    "CK_orders_foreman_workflow_states_current_step",
                    "\"CurrentStep\" IN ('before', 'during', 'after', 'done')");
                t.HasCheckConstraint(
                    "CK_orders_foreman_workflow_states_before_status",
                    "\"BeforeStatus\" IN ('not_started', 'in_progress', 'submitted', 'confirmed')");
                t.HasCheckConstraint(
                    "CK_orders_foreman_workflow_states_during_status",
                    "\"DuringStatus\" IN ('not_started', 'in_progress', 'submitted', 'confirmed')");
                t.HasCheckConstraint(
                    "CK_orders_foreman_workflow_states_after_status",
                    "\"AfterStatus\" IN ('not_started', 'in_progress', 'submitted', 'confirmed')");
                t.HasCheckConstraint(
                    "CK_orders_foreman_workflow_states_before_approval_state",
                    "\"BeforeApprovalState\" IN ('not_requested', 'pending', 'approved', 'rejected')");
            });
        orderV2ForemanWorkflowStates.HasKey(x => x.OrderId);
        orderV2ForemanWorkflowStates.Property(x => x.CurrentStep).HasMaxLength(32).IsRequired();
        orderV2ForemanWorkflowStates.Property(x => x.BeforeStatus).HasMaxLength(32).IsRequired();
        orderV2ForemanWorkflowStates.Property(x => x.DuringStatus).HasMaxLength(32).IsRequired();
        orderV2ForemanWorkflowStates.Property(x => x.AfterStatus).HasMaxLength(32).IsRequired();
        orderV2ForemanWorkflowStates.Property(x => x.BeforeApprovalState).HasMaxLength(32).IsRequired();
        orderV2ForemanWorkflowStates.Property(x => x.BeforeApprovedByRole).HasMaxLength(64);
        orderV2ForemanWorkflowStates.Property(x => x.CreatedAt).IsRequired();
        orderV2ForemanWorkflowStates.Property(x => x.UpdatedAt).IsRequired();

        orderV2ForemanWorkflowStates
            .HasOne<OrderV2OrderEntity>()
            .WithMany()
            .HasForeignKey(x => x.OrderId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}

internal sealed class OrderV2RealtimeEventEntityConfiguration : IEntityTypeConfiguration<OrderV2RealtimeEventEntity>
{
    public void Configure(EntityTypeBuilder<OrderV2RealtimeEventEntity> orderV2RealtimeEvents)
    {
        orderV2RealtimeEvents.ToTable("realtime_events", "orders");
        orderV2RealtimeEvents.HasKey(x => x.Id);
        orderV2RealtimeEvents.HasIndex(x => new { x.OrderId, x.Id });
        orderV2RealtimeEvents.Property(x => x.Id).ValueGeneratedOnAdd();
        orderV2RealtimeEvents.Property(x => x.ChangeKind).HasMaxLength(64).IsRequired();
        orderV2RealtimeEvents.Property(x => x.WorkDocumentationFingerprint).HasMaxLength(128);
        orderV2RealtimeEvents.Property(x => x.OccurredAtUtc).IsRequired();
        orderV2RealtimeEvents
            .Property(x => x.AudienceAccountIdsJson)
            .HasColumnName("audience_account_ids")
            .HasColumnType("jsonb")
            .HasDefaultValueSql("'[]'::jsonb")
            .IsRequired();

        orderV2RealtimeEvents
            .HasOne<OrderV2OrderEntity>()
            .WithMany()
            .HasForeignKey(x => x.OrderId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
