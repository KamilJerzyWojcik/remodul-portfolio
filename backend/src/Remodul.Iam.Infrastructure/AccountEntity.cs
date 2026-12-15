using Remodul.Iam.Domain;

namespace Remodul.Iam.Infrastructure;

public sealed class AccountEntity
{
    public Guid Id { get; set; }
    public required string CompanyName { get; set; }
    public required string Login { get; set; }
    public required string PasswordHash { get; set; }
    public AccountRole Role { get; set; }
    public AccountKind AccountKind { get; set; } = AccountKind.TenantOwner;
    public AccountStatus Status { get; set; }
    public string? LogoContentType { get; set; }
    public byte[]? LogoContent { get; set; }
    public DateTimeOffset? LogoUpdatedAtUtc { get; set; }
}

