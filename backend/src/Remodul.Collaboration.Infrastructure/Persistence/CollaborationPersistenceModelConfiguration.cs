using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Remodul.Collaboration.Infrastructure.Persistence;

public static class CollaborationPersistenceModelConfiguration
{
    public static ModelBuilder ApplyCollaborationPersistenceModel(this ModelBuilder modelBuilder)
    {
        modelBuilder.ApplyConfigurationsFromAssembly(
            typeof(PartnershipEntity).Assembly,
            type => type.Namespace == typeof(CollaborationPersistenceModelConfiguration).Namespace);

        return modelBuilder;
    }
}

internal sealed class PartnershipEntityConfiguration : IEntityTypeConfiguration<PartnershipEntity>
{
    public void Configure(EntityTypeBuilder<PartnershipEntity> partnerships)
    {
        partnerships.ToTable("collaboration_partnerships");
        partnerships.HasKey(x => x.Id);
        partnerships.HasIndex(x => new { x.ClientAccountId, x.ContractorAccountId }).IsUnique();

        partnerships.Property(x => x.ClientAccountId).HasColumnName(nameof(PartnershipEntity.ClientAccountId));
        partnerships.Property(x => x.ContractorAccountId).HasColumnName(nameof(PartnershipEntity.ContractorAccountId));
        partnerships.Property(x => x.IsArchived).IsRequired().HasColumnName(nameof(PartnershipEntity.IsArchived));
    }
}

internal sealed class ContractEntityConfiguration : IEntityTypeConfiguration<ContractEntity>
{
    public void Configure(EntityTypeBuilder<ContractEntity> contracts)
    {
        contracts.ToTable("collaboration_contracts");
        contracts.HasKey(x => x.Id);
        contracts.HasIndex(x => x.PartnershipId).IsUnique();

        contracts.Property(x => x.Status).IsRequired().HasColumnName(nameof(ContractEntity.Status));
        contracts.Property(x => x.TemplateDayOfWeek).IsRequired();
        contracts.Property(x => x.ArrivalFrom).IsRequired();
        contracts.Property(x => x.ArrivalTo).IsRequired();
        contracts.Property(x => x.LeadTimeDays).IsRequired();
        contracts.Property(x => x.CancellationFreeDays).IsRequired();
        contracts.Property(x => x.DeviationsRequireJustification).IsRequired();
        contracts.Property(x => x.PendingAcceptanceByRole).IsRequired();
        contracts.Property(x => x.PartnershipId).HasColumnName(nameof(ContractEntity.PartnershipId));
        contracts.Property(x => x.DraftOwnerRole);
        contracts.Property(x => x.DraftTemplateDayOfWeek);
        contracts.Property(x => x.DraftArrivalFrom);
        contracts.Property(x => x.DraftArrivalTo);
        contracts.Property(x => x.DraftLeadTimeDays);

        contracts
            .HasOne<PartnershipEntity>()
            .WithMany()
            .HasForeignKey(x => x.PartnershipId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}

internal sealed class ContractHistoryEntityConfiguration : IEntityTypeConfiguration<ContractHistoryEntity>
{
    public void Configure(EntityTypeBuilder<ContractHistoryEntity> contractHistory)
    {
        contractHistory.ToTable("collaboration_contract_history");
        contractHistory.HasKey(x => x.Id);
        contractHistory.HasIndex(x => new { x.ContractId, x.OccurredAt });

        contractHistory.Property(x => x.OccurredAt).IsRequired();
        contractHistory.Property(x => x.EntryType).IsRequired();
        contractHistory.Property(x => x.ActorRole).IsRequired();

        contractHistory
            .HasOne<ContractEntity>()
            .WithMany()
            .HasForeignKey(x => x.ContractId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}

internal sealed class DashboardEventEntityConfiguration : IEntityTypeConfiguration<DashboardEventEntity>
{
    public void Configure(EntityTypeBuilder<DashboardEventEntity> dashboardEvents)
    {
        dashboardEvents.ToTable("collaboration_dashboard_events");
        dashboardEvents.HasKey(x => x.Id);
        dashboardEvents.HasIndex(x => new { x.AccountId, x.OccurredAt });

        dashboardEvents.Property(x => x.OccurredAt).IsRequired();
        dashboardEvents.Property(x => x.EventType).IsRequired();
        dashboardEvents.Property(x => x.PayloadJson).IsRequired();
    }
}
