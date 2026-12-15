using Microsoft.EntityFrameworkCore;
using Remodul.Collaboration.Infrastructure;
using Remodul.Directories.Infrastructure;
using Remodul.Iam.Infrastructure;
using Remodul.Notifications.Infrastructure;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Api.Infrastructure.Persistence.Configurations;

public static class RemodulCrossModuleRelationshipConfiguration
{
    public static ModelBuilder ApplyRemodulCrossModuleRelationships(this ModelBuilder modelBuilder)
    {
        ApplyCollaborationAccountRelationships(modelBuilder);
        ApplyDirectoriesAccountRelationships(modelBuilder);
        ApplyOrdersAccountRelationships(modelBuilder);
        ApplyNotificationsAccountRelationships(modelBuilder);

        return modelBuilder;
    }

    private static void ApplyCollaborationAccountRelationships(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<PartnershipEntity>()
            .HasOne<AccountEntity>()
            .WithMany()
            .HasForeignKey(x => x.ClientAccountId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<PartnershipEntity>()
            .HasOne<AccountEntity>()
            .WithMany()
            .HasForeignKey(x => x.ContractorAccountId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<DashboardEventEntity>()
            .HasOne<AccountEntity>()
            .WithMany()
            .HasForeignKey(x => x.AccountId)
            .OnDelete(DeleteBehavior.Restrict);
    }

    private static void ApplyDirectoriesAccountRelationships(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<ForemanEntity>()
            .HasOne<AccountEntity>()
            .WithMany()
            .HasForeignKey(x => x.ContractorAccountId)
            .OnDelete(DeleteBehavior.Restrict);
    }

    private static void ApplyOrdersAccountRelationships(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<OrderV2ActorProfileEntity>()
            .HasOne<AccountEntity>()
            .WithMany()
            .HasForeignKey(x => x.AccountId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<OrderV2ActorProfileEntity>()
            .HasOne<AccountEntity>()
            .WithMany()
            .HasForeignKey(x => x.TenantAccountId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<OrderV2PartnerContactEntity>()
            .HasOne<AccountEntity>()
            .WithMany()
            .HasForeignKey(x => x.AccountId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<OrderV2PartnerContactEntity>()
            .HasOne<AccountEntity>()
            .WithMany()
            .HasForeignKey(x => x.TenantAccountId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<OrderV2WarehousemanContactEntity>()
            .HasOne<AccountEntity>()
            .WithMany()
            .HasForeignKey(x => x.AccountId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<OrderV2WarehousemanContactEntity>()
            .HasOne<AccountEntity>()
            .WithMany()
            .HasForeignKey(x => x.TenantAccountId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<OrderV2OrderEntity>()
            .HasOne<AccountEntity>()
            .WithMany()
            .HasForeignKey(x => x.ClientAccountId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<OrderV2OrderEntity>()
            .HasOne<AccountEntity>()
            .WithMany()
            .HasForeignKey(x => x.ContractorAccountId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<OrderV2OrderEntity>()
            .HasOne<AccountEntity>()
            .WithMany()
            .HasForeignKey(x => x.PartnerId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<OrderV2ExceptionDecisionEntity>()
            .HasOne<AccountEntity>()
            .WithMany()
            .HasForeignKey(x => x.DecidedByAccountId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<OrderV2SubcontractorEntity>()
            .HasOne<AccountEntity>()
            .WithMany()
            .HasForeignKey(x => x.ContractorAccountId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<OrderV2SubcontractorEntity>()
            .HasOne<AccountEntity>()
            .WithMany()
            .HasForeignKey(x => x.AccountId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<OrderV2WorkerEntity>()
            .HasOne<AccountEntity>()
            .WithMany()
            .HasForeignKey(x => x.ContractorAccountId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<OrderV2HistoryEntryEntity>()
            .HasOne<AccountEntity>()
            .WithMany()
            .HasForeignKey(x => x.ActorAccountId)
            .OnDelete(DeleteBehavior.Restrict);
    }

    private static void ApplyNotificationsAccountRelationships(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<WebPushSubscriptionEntity>()
            .HasOne<AccountEntity>()
            .WithMany()
            .HasForeignKey(x => x.AccountId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<ReleaseAnnouncementEntity>()
            .HasOne<AccountEntity>()
            .WithMany()
            .HasForeignKey(x => x.PublishedByAccountId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
