namespace Remodul.Iam.Application.Ports;

public sealed record ContractorCompanyProfileSnapshot(
    Guid AccountId,
    string CompanyName,
    string? LogoContentType,
    byte[]? LogoContent,
    DateTimeOffset? LogoUpdatedAtUtc);

public interface IContractorCompanyProfileRepository
{
    Task<ContractorCompanyProfileSnapshot?> Get(Guid accountId, CancellationToken cancellationToken);
    Task<bool> UpdateCompanyName(Guid accountId, string companyName, CancellationToken cancellationToken);
    Task<bool> SaveLogo(Guid accountId, string contentType, byte[] content, DateTimeOffset updatedAtUtc, CancellationToken cancellationToken);
    Task<bool> RemoveLogo(Guid accountId, CancellationToken cancellationToken);
}
