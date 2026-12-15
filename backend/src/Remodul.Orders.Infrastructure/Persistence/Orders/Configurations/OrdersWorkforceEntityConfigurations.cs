using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence.Orders.Configurations;

internal sealed class OrderV2SubcontractorEntityConfiguration : IEntityTypeConfiguration<OrderV2SubcontractorEntity>
{
    public void Configure(EntityTypeBuilder<OrderV2SubcontractorEntity> orderV2Subcontractors)
    {
        orderV2Subcontractors.ToTable("subcontractors", "orders");
        orderV2Subcontractors.HasKey(x => x.Id);
        orderV2Subcontractors.HasAlternateKey(x => new { x.Id, x.ContractorAccountId });
        orderV2Subcontractors.HasIndex(x => new { x.ContractorAccountId, x.Email }).IsUnique();
        orderV2Subcontractors.HasIndex(x => x.AccountId).IsUnique().HasFilter("\"AccountId\" IS NOT NULL");
        orderV2Subcontractors.Property(x => x.FirstName).HasMaxLength(120).IsRequired();
        orderV2Subcontractors.Property(x => x.LastName).HasMaxLength(120).IsRequired();
        orderV2Subcontractors.Property(x => x.Phone).HasMaxLength(64).IsRequired();
        orderV2Subcontractors.Property(x => x.Email).HasMaxLength(200).IsRequired();
        orderV2Subcontractors.Property(x => x.AccountId);
        orderV2Subcontractors.Property(x => x.PasswordHash).IsRequired();
        orderV2Subcontractors.Property(x => x.IsActive).IsRequired();
        orderV2Subcontractors.Property(x => x.CreatedAt).IsRequired();
    }
}

internal sealed class OrderV2WorkerEntityConfiguration : IEntityTypeConfiguration<OrderV2WorkerEntity>
{
    public void Configure(EntityTypeBuilder<OrderV2WorkerEntity> orderV2Workers)
    {
        orderV2Workers.ToTable("workers", "orders");
        orderV2Workers.HasKey(x => x.Id);
        orderV2Workers.HasIndex(x => new { x.SubcontractorId, x.Email }).IsUnique();
        orderV2Workers.Property(x => x.FirstName).HasMaxLength(120).IsRequired();
        orderV2Workers.Property(x => x.LastName).HasMaxLength(120).IsRequired();
        orderV2Workers.Property(x => x.Phone).HasMaxLength(64).IsRequired();
        orderV2Workers.Property(x => x.Email).HasMaxLength(200).IsRequired();
        orderV2Workers.Property(x => x.PasswordHash);
        orderV2Workers.Property(x => x.IsActive).IsRequired();
        orderV2Workers.Property(x => x.CreatedAt).IsRequired();

        orderV2Workers
            .HasOne<OrderV2SubcontractorEntity>()
            .WithMany()
            .HasForeignKey(x => x.SubcontractorId)
            .OnDelete(DeleteBehavior.Restrict);

        orderV2Workers
            .HasOne<OrderV2SubcontractorEntity>()
            .WithMany()
            .HasForeignKey(x => new { x.SubcontractorId, x.ContractorAccountId })
            .HasPrincipalKey(x => new { x.Id, x.ContractorAccountId })
            .OnDelete(DeleteBehavior.Restrict);
    }
}

internal sealed class OrderV2SubcontractorAssignmentEntityConfiguration : IEntityTypeConfiguration<OrderV2SubcontractorAssignmentEntity>
{
    public void Configure(EntityTypeBuilder<OrderV2SubcontractorAssignmentEntity> orderV2Assignments)
    {
        orderV2Assignments.ToTable(
            "subcontractor_assignments",
            "orders",
            t => t.HasCheckConstraint(
                "CK_orders_subcontractor_assignments_crew_status",
                "\"CrewStatus\" IN ('Pending', 'Completed')"));
        orderV2Assignments.HasKey(x => x.Id);
        orderV2Assignments.HasIndex(x => new { x.OrderId, x.SubcontractorId }).IsUnique();
        orderV2Assignments.Property(x => x.AssignedAt).IsRequired();
        orderV2Assignments.Property(x => x.CrewStatus).HasMaxLength(32).IsRequired();

        orderV2Assignments
            .HasOne<OrderV2OrderEntity>()
            .WithMany()
            .HasForeignKey(x => new { x.OrderId, x.ContractorAccountId })
            .HasPrincipalKey(x => new { x.Id, x.ContractorAccountId })
            .OnDelete(DeleteBehavior.Restrict);

        orderV2Assignments
            .HasOne<OrderV2SubcontractorEntity>()
            .WithMany()
            .HasForeignKey(x => new { x.SubcontractorId, x.ContractorAccountId })
            .HasPrincipalKey(x => new { x.Id, x.ContractorAccountId })
            .OnDelete(DeleteBehavior.Restrict);
    }
}

internal sealed class OrderV2MobileAssignmentEntityConfiguration : IEntityTypeConfiguration<OrderV2MobileAssignmentEntity>
{
    public void Configure(EntityTypeBuilder<OrderV2MobileAssignmentEntity> orderV2MobileAssignments)
    {
        orderV2MobileAssignments.ToTable(
            "mobile_assignments",
            "orders",
            t =>
            {
                t.HasCheckConstraint(
                    "CK_orders_mobile_assignments_assignment_type",
                    "\"AssignmentType\" IN ('Subcontractor', 'Worker')");
                t.HasCheckConstraint(
                    "CK_orders_mobile_assignments_target",
                    "(\"AssignmentType\" = 'Subcontractor' AND \"SubcontractorId\" IS NOT NULL AND \"WorkerId\" IS NULL) OR (\"AssignmentType\" = 'Worker' AND \"WorkerId\" IS NOT NULL AND \"SubcontractorId\" IS NULL)");
            });
        orderV2MobileAssignments.HasKey(x => x.Id);
        orderV2MobileAssignments.HasIndex(x => new { x.OrderId, x.ContractorAccountId }).IsUnique();
        orderV2MobileAssignments.HasIndex(x => new { x.SubcontractorId, x.ContractorAccountId });
        orderV2MobileAssignments.HasIndex(x => x.WorkerId);
        orderV2MobileAssignments.Property(x => x.AssignmentType).HasMaxLength(32).IsRequired();
        orderV2MobileAssignments.Property(x => x.AssignedAt).IsRequired();

        orderV2MobileAssignments
            .HasOne<OrderV2OrderEntity>()
            .WithMany()
            .HasForeignKey(x => new { x.OrderId, x.ContractorAccountId })
            .HasPrincipalKey(x => new { x.Id, x.ContractorAccountId })
            .OnDelete(DeleteBehavior.Restrict);

        orderV2MobileAssignments
            .HasOne<OrderV2SubcontractorEntity>()
            .WithMany()
            .HasForeignKey(x => new { x.SubcontractorId, x.ContractorAccountId })
            .HasPrincipalKey(x => new { x.Id, x.ContractorAccountId })
            .OnDelete(DeleteBehavior.Restrict);

        orderV2MobileAssignments
            .HasOne<OrderV2WorkerEntity>()
            .WithMany()
            .HasForeignKey(x => x.WorkerId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
