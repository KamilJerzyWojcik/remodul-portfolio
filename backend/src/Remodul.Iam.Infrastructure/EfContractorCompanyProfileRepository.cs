using Microsoft.EntityFrameworkCore;
using Remodul.Iam.Application.Ports;

namespace Remodul.Iam.Infrastructure;

public sealed class EfContractorCompanyProfileRepository(DbContext dbContext)
    : IContractorCompanyProfileRepository, IIamContractorBrandingReadPort
{
    private readonly DbContext _dbContext = dbContext;

    public async Task<ContractorCompanyProfileSnapshot?> Get(Guid accountId, CancellationToken cancellationToken)
    {
        var entity = await _dbContext.Set<AccountEntity>()
            .AsNoTracking()
            .SingleOrDefaultAsync(x => x.Id == accountId, cancellationToken);

        return entity is null
            ? null
            : new ContractorCompanyProfileSnapshot(
                entity.Id,
                entity.CompanyName,
                entity.LogoContentType,
                entity.LogoContent,
                entity.LogoUpdatedAtUtc);
    }

    public async Task<bool> UpdateCompanyName(Guid accountId, string companyName, CancellationToken cancellationToken)
    {
        var entity = await _dbContext.Set<AccountEntity>()
            .SingleOrDefaultAsync(x => x.Id == accountId, cancellationToken);
        if (entity is null)
            return false;

        entity.CompanyName = companyName;
        await _dbContext.SaveChangesAsync(cancellationToken);
        return true;
    }

    public async Task<bool> SaveLogo(
        Guid accountId,
        string contentType,
        byte[] content,
        DateTimeOffset updatedAtUtc,
        CancellationToken cancellationToken)
    {
        var entity = await _dbContext.Set<AccountEntity>()
            .SingleOrDefaultAsync(x => x.Id == accountId, cancellationToken);
        if (entity is null)
            return false;

        entity.LogoContentType = contentType;
        entity.LogoContent = content;
        entity.LogoUpdatedAtUtc = updatedAtUtc;
        await _dbContext.SaveChangesAsync(cancellationToken);
        return true;
    }

    public async Task<bool> RemoveLogo(Guid accountId, CancellationToken cancellationToken)
    {
        var entity = await _dbContext.Set<AccountEntity>()
            .SingleOrDefaultAsync(x => x.Id == accountId, cancellationToken);
        if (entity is null)
            return false;

        entity.LogoContentType = null;
        entity.LogoContent = null;
        entity.LogoUpdatedAtUtc = null;
        await _dbContext.SaveChangesAsync(cancellationToken);
        return true;
    }

    public async Task<IamContractorBrandingModel?> GetByAccountId(Guid accountId, CancellationToken cancellationToken)
    {
        var profile = await Get(accountId, cancellationToken);
        if (profile is null)
            return null;

        var hasLogo = profile.LogoContent is { Length: > 0 } && !string.IsNullOrWhiteSpace(profile.LogoContentType);
        var logoDataUrl = hasLogo
            ? $"data:{profile.LogoContentType};base64,{Convert.ToBase64String(profile.LogoContent!)}"
            : null;

        return new IamContractorBrandingModel(accountId, profile.CompanyName, logoDataUrl);
    }
}
