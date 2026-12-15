using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Remodul.Orders.Infrastructure.OrdersV2;
using Remodul.SharedKernel.Validation;

namespace Remodul.Orders.Infrastructure.Persistence.Orders.Configurations;

internal sealed class OrderV2OrderEntityConfiguration : IEntityTypeConfiguration<OrderV2OrderEntity>
{
    public void Configure(EntityTypeBuilder<OrderV2OrderEntity> orderV2Orders)
    {
        orderV2Orders.ToTable(
            "orders",
            "orders",
            t =>
            {
                t.HasCheckConstraint("CK_orders_orders_form_stage", "\"FormStage\" IN ('Inicjalizacja', 'ZbieranieInformacji', 'WRealizacji', 'WystawianieFaktury')");
                t.HasCheckConstraint("CK_orders_orders_business_status", "\"BusinessStatus\" IN ('Draft', 'DoUzupelnienia', 'Gotowe72h', 'Kara72h', 'WRealizacji', 'WystawianieFaktury', 'FakturaWystawiona', 'Zamkniete', 'Odwolane')");
                t.HasCheckConstraint("CK_orders_orders_exception_justification", "NOT \"ExceptionMode\" OR (\"ExceptionJustification\" IS NOT NULL AND length(trim(\"ExceptionJustification\")) > 0)");
            });
        orderV2Orders.HasKey(x => x.Id);
        orderV2Orders.HasAlternateKey(x => new { x.Id, x.ContractorAccountId });
        orderV2Orders.HasIndex(x => x.OrderNumber).IsUnique();
        orderV2Orders.HasIndex(x => new { x.BusinessStatus, x.ExecutionDate });
        orderV2Orders
            .HasIndex(x => new { x.ClientAccountId, x.CreatedBySpecialistAccountId, x.BusinessStatus, x.ExecutionDate })
            .HasDatabaseName("IX_orders_orders_client_specialist_status_execution");
        orderV2Orders.HasIndex(x => new { x.ContractorAccountId, x.BusinessStatus, x.ExecutionDate });
        orderV2Orders.Property(x => x.OrderNumber).HasMaxLength(64).IsRequired();
        orderV2Orders.Property(x => x.OrderType).HasMaxLength(64).IsRequired();
        orderV2Orders.Property(x => x.Location).HasMaxLength(CommonInputValidation.OrderLocationMaxLength);
        orderV2Orders.Property(x => x.CreatedBySpecialistAccountId);
        orderV2Orders.Property(x => x.ExecutionDate).IsRequired();
        orderV2Orders.Property(x => x.FormStage).HasMaxLength(64).IsRequired();
        orderV2Orders.Property(x => x.BusinessStatus).HasMaxLength(64).IsRequired();
        orderV2Orders.Property(x => x.ExceptionMode).IsRequired();
        orderV2Orders.Property(x => x.ExceptionJustification).HasMaxLength(2000);
        orderV2Orders.Property(x => x.Penalty72hApplied).IsRequired();
        orderV2Orders.Property(x => x.CreatedAt).IsRequired();
    }
}

internal sealed class OrderV2ExceptionDecisionEntityConfiguration : IEntityTypeConfiguration<OrderV2ExceptionDecisionEntity>
{
    public void Configure(EntityTypeBuilder<OrderV2ExceptionDecisionEntity> orderV2ExceptionDecisions)
    {
        orderV2ExceptionDecisions.ToTable(
            "exception_decisions",
            "orders",
            t => t.HasCheckConstraint(
                "CK_orders_exception_decisions_decision",
                "\"Decision\" IN ('Approved', 'Rejected')"));
        orderV2ExceptionDecisions.HasKey(x => x.Id);
        orderV2ExceptionDecisions.HasIndex(x => x.OrderId);
        orderV2ExceptionDecisions.Property(x => x.Decision).HasMaxLength(32).IsRequired();
        orderV2ExceptionDecisions.Property(x => x.DecidedByRole).HasMaxLength(64).IsRequired();
        orderV2ExceptionDecisions.Property(x => x.Reason).HasMaxLength(2000);
        orderV2ExceptionDecisions.Property(x => x.DecidedAt).IsRequired();

        orderV2ExceptionDecisions
            .HasOne<OrderV2OrderEntity>()
            .WithMany()
            .HasForeignKey(x => x.OrderId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}

internal sealed class OrderV2WarehouseDeliveryObjectEntityConfiguration : IEntityTypeConfiguration<OrderV2WarehouseDeliveryObjectEntity>
{
    public void Configure(EntityTypeBuilder<OrderV2WarehouseDeliveryObjectEntity> orderV2WarehouseDeliveryObjects)
    {
        orderV2WarehouseDeliveryObjects.ToTable(
            "warehouse_delivery_objects",
            "orders",
            t =>
            {
                t.HasCheckConstraint(
                    "CK_orders_warehouse_delivery_objects_tag",
                    "(\"TransportToWarehouse\" AND \"Tag\" = 'Magazyn klienta') OR (NOT \"TransportToWarehouse\" AND \"Tag\" = 'Utylizacja')");
                t.HasCheckConstraint(
                    "CK_orders_warehouse_delivery_objects_status",
                    "(\"TransportToWarehouse\" AND \"Status\" = 'Do wysyłki (magazyn klienta)') OR (NOT \"TransportToWarehouse\" AND \"Status\" = 'Do utylizacji')");
            });
        orderV2WarehouseDeliveryObjects.HasKey(x => x.Id);
        orderV2WarehouseDeliveryObjects.HasIndex(x => new { x.OrderId, x.ContractorAccountId, x.Sequence }).IsUnique();
        orderV2WarehouseDeliveryObjects.Property(x => x.Name).HasMaxLength(300).IsRequired();
        orderV2WarehouseDeliveryObjects.Property(x => x.Tag).HasMaxLength(64).IsRequired();
        orderV2WarehouseDeliveryObjects.Property(x => x.Status).HasMaxLength(96).IsRequired();
        orderV2WarehouseDeliveryObjects.Property(x => x.TransportToWarehouse)
            .IsRequired()
            .HasDefaultValue(true);
        orderV2WarehouseDeliveryObjects.Property(x => x.Sequence).IsRequired();
        orderV2WarehouseDeliveryObjects.Property(x => x.CreatedAt).IsRequired();
        orderV2WarehouseDeliveryObjects.Property(x => x.CreatedByRole)
            .HasMaxLength(32)
            .IsRequired()
            .HasDefaultValue("specialist");

        orderV2WarehouseDeliveryObjects
            .HasOne<OrderV2OrderEntity>()
            .WithMany()
            .HasForeignKey(x => new { x.OrderId, x.ContractorAccountId })
            .HasPrincipalKey(x => new { x.Id, x.ContractorAccountId })
            .OnDelete(DeleteBehavior.Cascade);
    }
}
