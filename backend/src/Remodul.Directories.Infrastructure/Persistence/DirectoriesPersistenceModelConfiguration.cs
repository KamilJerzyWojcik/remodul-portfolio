using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Remodul.Directories.Infrastructure.Persistence;

public static class DirectoriesPersistenceModelConfiguration
{
    public static ModelBuilder ApplyDirectoriesPersistenceModel(this ModelBuilder modelBuilder)
    {
        modelBuilder.ApplyConfigurationsFromAssembly(
            typeof(ForemanEntity).Assembly,
            type => type.Namespace == typeof(DirectoriesPersistenceModelConfiguration).Namespace);

        return modelBuilder;
    }
}

internal sealed class ForemanEntityConfiguration : IEntityTypeConfiguration<ForemanEntity>
{
    public void Configure(EntityTypeBuilder<ForemanEntity> foremen)
    {
        foremen.ToTable("directories_foremen");
        foremen.HasKey(x => x.Id);
        foremen.HasIndex(x => new { x.ContractorAccountId, x.LastName, x.FirstName });

        foremen.Property(x => x.ContractorAccountId).HasColumnName(nameof(ForemanEntity.ContractorAccountId));
        foremen.Property(x => x.FirstName).HasMaxLength(120).IsRequired().HasColumnName(nameof(ForemanEntity.FirstName));
        foremen.Property(x => x.LastName).HasMaxLength(120).IsRequired().HasColumnName(nameof(ForemanEntity.LastName));
        foremen.Property(x => x.Phone).HasMaxLength(64).IsRequired().HasColumnName(nameof(ForemanEntity.Phone));
    }
}

internal sealed class ForemanBookingEntityConfiguration : IEntityTypeConfiguration<ForemanBookingEntity>
{
    public void Configure(EntityTypeBuilder<ForemanBookingEntity> bookings)
    {
        bookings.ToTable("directories_foreman_bookings");
        bookings.HasKey(x => x.Id);
        bookings.HasIndex(x => new { x.ForemanId, x.Date }).IsUnique();
        bookings.Property(x => x.ForemanId).HasColumnName(nameof(ForemanBookingEntity.ForemanId));
        bookings.Property(x => x.Date).IsRequired().HasColumnName(nameof(ForemanBookingEntity.Date));

        bookings
            .HasOne<ForemanEntity>()
            .WithMany()
            .HasForeignKey(x => x.ForemanId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
