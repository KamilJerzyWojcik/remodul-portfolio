using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence.Orders.Configurations;

internal sealed class OrderV2ActorProfileEntityConfiguration : IEntityTypeConfiguration<OrderV2ActorProfileEntity>
{
    public void Configure(EntityTypeBuilder<OrderV2ActorProfileEntity> orderV2ActorProfiles)
    {
        orderV2ActorProfiles.ToTable(
            "actor_profiles",
            "orders",
            t => t.HasCheckConstraint(
                "CK_orders_actor_profiles_orders_role",
                "\"OrdersRole\" IN ('Klient', 'Specjalista', 'Partner', 'Magazynier', 'Wykonawca', 'Koordynator', 'Podwykonawca', 'Pracownik')"));
        orderV2ActorProfiles.HasKey(x => x.AccountId);
        orderV2ActorProfiles.Property(x => x.OrdersRole).HasMaxLength(64).IsRequired();
        orderV2ActorProfiles.Property(x => x.FirstName).HasMaxLength(120);
        orderV2ActorProfiles.Property(x => x.LastName).HasMaxLength(120);
        orderV2ActorProfiles.Property(x => x.Phone).HasMaxLength(64);
        orderV2ActorProfiles.Property(x => x.Email).HasMaxLength(200);
        orderV2ActorProfiles.Property(x => x.IsActive).IsRequired();
        orderV2ActorProfiles.Property(x => x.CreatedAt).IsRequired();
    }
}

internal sealed class OrderV2PartnerContactEntityConfiguration : IEntityTypeConfiguration<OrderV2PartnerContactEntity>
{
    public void Configure(EntityTypeBuilder<OrderV2PartnerContactEntity> orderV2PartnerContacts)
    {
        orderV2PartnerContacts.ToTable("partner_contacts", "orders");
        orderV2PartnerContacts.HasKey(x => x.AccountId);
        orderV2PartnerContacts.HasIndex(x => new { x.TenantAccountId, x.Email }).IsUnique();
        orderV2PartnerContacts.Property(x => x.FirstName).HasMaxLength(120).IsRequired();
        orderV2PartnerContacts.Property(x => x.LastName).HasMaxLength(120).IsRequired();
        orderV2PartnerContacts.Property(x => x.Phone).HasMaxLength(64).IsRequired();
        orderV2PartnerContacts.Property(x => x.Email).HasMaxLength(200).IsRequired();
        orderV2PartnerContacts.Property(x => x.IsActive).IsRequired();
        orderV2PartnerContacts.Property(x => x.CreatedAt).IsRequired();
    }
}

internal sealed class OrderV2WarehousemanContactEntityConfiguration : IEntityTypeConfiguration<OrderV2WarehousemanContactEntity>
{
    public void Configure(EntityTypeBuilder<OrderV2WarehousemanContactEntity> orderV2WarehousemanContacts)
    {
        orderV2WarehousemanContacts.ToTable("warehouseman_contacts", "orders");
        orderV2WarehousemanContacts.HasKey(x => x.AccountId);
        orderV2WarehousemanContacts.HasIndex(x => new { x.TenantAccountId, x.Email }).IsUnique();
        orderV2WarehousemanContacts.Property(x => x.FirstName).HasMaxLength(120).IsRequired();
        orderV2WarehousemanContacts.Property(x => x.LastName).HasMaxLength(120).IsRequired();
        orderV2WarehousemanContacts.Property(x => x.Phone).HasMaxLength(64).IsRequired();
        orderV2WarehousemanContacts.Property(x => x.Email).HasMaxLength(200).IsRequired();
        orderV2WarehousemanContacts.Property(x => x.IsActive).IsRequired();
        orderV2WarehousemanContacts.Property(x => x.CreatedAt).IsRequired();
    }
}
