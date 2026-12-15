using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Remodul.Iam.Domain;

namespace Remodul.Iam.Infrastructure.Persistence;

public static class IamPersistenceModelConfiguration
{
    public static ModelBuilder ApplyIamPersistenceModel(this ModelBuilder modelBuilder)
    {
        modelBuilder.ApplyConfigurationsFromAssembly(
            typeof(AccountEntity).Assembly,
            type => type.Namespace == typeof(IamPersistenceModelConfiguration).Namespace);

        return modelBuilder;
    }
}

internal sealed class AccountEntityConfiguration : IEntityTypeConfiguration<AccountEntity>
{
    public void Configure(EntityTypeBuilder<AccountEntity> accounts)
    {
        accounts.ToTable("iam_accounts");
        accounts.HasKey(x => x.Id);
        accounts.HasIndex(x => x.Login).IsUnique();

        accounts.Property(x => x.CompanyName).HasMaxLength(200).IsRequired().HasColumnName(nameof(AccountEntity.CompanyName));
        accounts.Property(x => x.Login).HasMaxLength(100).IsRequired().HasColumnName(nameof(AccountEntity.Login));
        accounts.Property(x => x.PasswordHash).IsRequired().HasColumnName(nameof(AccountEntity.PasswordHash));
        accounts.Property(x => x.Role).IsRequired().HasColumnName(nameof(AccountEntity.Role));
        accounts.Property(x => x.AccountKind).IsRequired().HasDefaultValue(AccountKind.TenantOwner).HasColumnName(nameof(AccountEntity.AccountKind));
        accounts.Property(x => x.Status).IsRequired().HasColumnName(nameof(AccountEntity.Status));
        accounts.Property(x => x.LogoContentType).HasMaxLength(100).HasColumnName(nameof(AccountEntity.LogoContentType));
        accounts.Property(x => x.LogoContent).HasColumnName(nameof(AccountEntity.LogoContent));
        accounts.Property(x => x.LogoUpdatedAtUtc).HasColumnName(nameof(AccountEntity.LogoUpdatedAtUtc));
    }
}

internal sealed class BrowserSessionEntityConfiguration : IEntityTypeConfiguration<BrowserSessionEntity>
{
    public void Configure(EntityTypeBuilder<BrowserSessionEntity> browserSessions)
    {
        browserSessions.ToTable("iam_browser_sessions");
        browserSessions.HasKey(x => x.Id);
        browserSessions.HasIndex(x => x.SessionIdHash).IsUnique();
        browserSessions.HasIndex(x => new { x.AccountId, x.ExpiresAtUtc });
        browserSessions.Property(x => x.SessionIdHash).HasMaxLength(128).IsRequired();
        browserSessions.Property(x => x.CsrfTokenHash).HasMaxLength(128).IsRequired();
        browserSessions.Property(x => x.AuthMethod).HasMaxLength(32).IsRequired();
        browserSessions.Property(x => x.CreatedAtUtc).IsRequired();
        browserSessions.Property(x => x.ExpiresAtUtc).IsRequired();
        browserSessions.Property(x => x.LastSeenAtUtc).IsRequired();
        browserSessions.Property(x => x.UserAgent).HasMaxLength(500);
        browserSessions.Property(x => x.IpAddress).HasMaxLength(64);

        browserSessions
            .HasOne<AccountEntity>()
            .WithMany()
            .HasForeignKey(x => x.AccountId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
