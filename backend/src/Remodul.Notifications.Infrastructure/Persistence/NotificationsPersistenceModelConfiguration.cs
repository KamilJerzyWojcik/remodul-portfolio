using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Remodul.Notifications.Infrastructure.Persistence;

public static class NotificationsPersistenceModelConfiguration
{
    public static ModelBuilder ApplyNotificationsPersistenceModel(this ModelBuilder modelBuilder)
    {
        modelBuilder.ApplyConfigurationsFromAssembly(
            typeof(WebPushSubscriptionEntity).Assembly,
            type => type.Namespace == typeof(NotificationsPersistenceModelConfiguration).Namespace);

        return modelBuilder;
    }
}

internal sealed class WebPushSubscriptionEntityConfiguration : IEntityTypeConfiguration<WebPushSubscriptionEntity>
{
    public void Configure(EntityTypeBuilder<WebPushSubscriptionEntity> webPushSubscriptions)
    {
        webPushSubscriptions.ToTable("notifications_web_push_subscriptions");
        webPushSubscriptions.HasKey(x => x.InstallationId);
        webPushSubscriptions.Property(x => x.InstallationId).HasMaxLength(128);
        webPushSubscriptions.Property(x => x.Endpoint).HasMaxLength(2000).IsRequired();
        webPushSubscriptions.Property(x => x.P256Dh).HasMaxLength(256).IsRequired();
        webPushSubscriptions.Property(x => x.Auth).HasMaxLength(256).IsRequired();
        webPushSubscriptions.Property(x => x.Channels).HasColumnType("text[]").IsRequired();
        webPushSubscriptions.Property(x => x.IsActive).IsRequired();
        webPushSubscriptions.Property(x => x.CreatedAtUtc).IsRequired();
        webPushSubscriptions.Property(x => x.UpdatedAtUtc).IsRequired();
        webPushSubscriptions.HasIndex(x => x.IsActive);
        webPushSubscriptions
            .HasIndex(x => new { x.IsActive, x.Endpoint, x.UpdatedAtUtc })
            .HasDatabaseName("IX_notif_web_push_active_endpoint_updated");
    }
}

internal sealed class ReleaseAnnouncementEntityConfiguration : IEntityTypeConfiguration<ReleaseAnnouncementEntity>
{
    public void Configure(EntityTypeBuilder<ReleaseAnnouncementEntity> releaseAnnouncements)
    {
        releaseAnnouncements.ToTable("notifications_release_announcements");
        releaseAnnouncements.HasKey(x => x.ReleaseId);
        releaseAnnouncements.Property(x => x.ReleaseId).HasMaxLength(128);
        releaseAnnouncements.Property(x => x.GitSha).HasMaxLength(64).IsRequired();
        releaseAnnouncements.Property(x => x.Title).HasMaxLength(200).IsRequired();
        releaseAnnouncements.Property(x => x.Body).HasMaxLength(500).IsRequired();
        releaseAnnouncements.Property(x => x.Url).HasMaxLength(500).IsRequired();
        releaseAnnouncements.Property(x => x.BuiltAtUtc).IsRequired();
        releaseAnnouncements.Property(x => x.PublishedAtUtc).IsRequired();
    }
}

internal sealed class ReleaseDispatchEntityConfiguration : IEntityTypeConfiguration<ReleaseDispatchEntity>
{
    public void Configure(EntityTypeBuilder<ReleaseDispatchEntity> releaseDispatches)
    {
        releaseDispatches.ToTable("notifications_release_dispatches");
        releaseDispatches.HasKey(x => x.ReleaseId);
        releaseDispatches.Property(x => x.ReleaseId).HasMaxLength(128);
        releaseDispatches.Property(x => x.Status).HasMaxLength(32).IsRequired();
        releaseDispatches.Property(x => x.AttemptCount).IsRequired();
        releaseDispatches.Property(x => x.LastError).HasMaxLength(2000);
        releaseDispatches.HasIndex(x => x.Status);

        releaseDispatches
            .HasOne<ReleaseAnnouncementEntity>()
            .WithMany()
            .HasForeignKey(x => x.ReleaseId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}

internal sealed class ReleaseDeliveryResultEntityConfiguration : IEntityTypeConfiguration<ReleaseDeliveryResultEntity>
{
    public void Configure(EntityTypeBuilder<ReleaseDeliveryResultEntity> releaseDeliveryResults)
    {
        releaseDeliveryResults.ToTable("notifications_release_delivery_results");
        releaseDeliveryResults.HasKey(x => new { x.ReleaseId, x.InstallationId });
        releaseDeliveryResults.Property(x => x.ReleaseId).HasMaxLength(128);
        releaseDeliveryResults.Property(x => x.InstallationId).HasMaxLength(128);
        releaseDeliveryResults.Property(x => x.Status).HasMaxLength(32).IsRequired();
        releaseDeliveryResults.Property(x => x.AttemptCount).IsRequired();
        releaseDeliveryResults.Property(x => x.LastDispatchAttemptNumber).IsRequired().HasDefaultValue(0);
        releaseDeliveryResults.Property(x => x.LastAttemptAtUtc).IsRequired();
        releaseDeliveryResults.Property(x => x.LastError).HasMaxLength(2000);
        releaseDeliveryResults.HasIndex(x => x.Status);

        releaseDeliveryResults
            .HasOne<ReleaseAnnouncementEntity>()
            .WithMany()
            .HasForeignKey(x => x.ReleaseId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
