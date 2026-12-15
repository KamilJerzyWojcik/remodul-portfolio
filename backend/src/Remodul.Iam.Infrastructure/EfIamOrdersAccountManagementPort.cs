using Microsoft.EntityFrameworkCore;
using Remodul.Iam.Application.Ports;
using Remodul.Iam.Domain;

namespace Remodul.Iam.Infrastructure;

public sealed class EfIamOrdersAccountManagementPort(DbContext dbContext) : IIamOrdersAccountManagementPort
{
    private readonly DbContext _dbContext = dbContext;

    public async Task<IamOrdersAccountModel?> GetById(Guid accountId, CancellationToken cancellationToken)
    {
        var entity = await _dbContext.Set<AccountEntity>()
            .AsNoTracking()
            .SingleOrDefaultAsync(x => x.Id == accountId, cancellationToken);

        return entity is null
            ? null
            : ToModel(entity);
    }

    public async Task<IamOrdersAccountModel?> GetByLogin(string normalizedLogin, CancellationToken cancellationToken)
    {
        var login = normalizedLogin.Trim().ToLowerInvariant();
        var entity = await _dbContext.Set<AccountEntity>()
            .AsNoTracking()
            .SingleOrDefaultAsync(x => x.Login.ToLower() == login, cancellationToken);

        return entity is null
            ? null
            : ToModel(entity);
    }

    public async Task<IReadOnlyDictionary<Guid, IamOrdersAccountModel>> GetByIds(
        IReadOnlyCollection<Guid> accountIds,
        CancellationToken cancellationToken)
    {
        if (accountIds.Count == 0)
            return new Dictionary<Guid, IamOrdersAccountModel>();

        var ids = accountIds.Distinct().ToArray();
        var rows = await _dbContext.Set<AccountEntity>()
            .AsNoTracking()
            .Where(x => ids.Contains(x.Id))
            .ToListAsync(cancellationToken);

        return rows.ToDictionary(x => x.Id, ToModel);
    }

    public Task<bool> ExistsByLogin(
        string normalizedLogin,
        Guid? excludedAccountId,
        CancellationToken cancellationToken)
    {
        var login = normalizedLogin.Trim().ToLowerInvariant();
        var query = _dbContext.Set<AccountEntity>()
            .AsNoTracking()
            .Where(x => x.Login.ToLower() == login);

        if (excludedAccountId.HasValue)
            query = query.Where(x => x.Id != excludedAccountId.Value);

        return query.AnyAsync(cancellationToken);
    }

    public async Task<bool> UpdateAccount(
        Guid accountId,
        string companyName,
        string login,
        string? passwordHash,
        CancellationToken cancellationToken)
    {
        var entity = await _dbContext.Set<AccountEntity>()
            .SingleOrDefaultAsync(x => x.Id == accountId, cancellationToken);
        if (entity is null)
            return false;

        entity.CompanyName = companyName;
        entity.Login = login;
        if (!string.IsNullOrWhiteSpace(passwordHash))
            entity.PasswordHash = passwordHash;

        await _dbContext.SaveChangesAsync(cancellationToken);
        return true;
    }

    public async Task<bool> SetPasswordHash(
        Guid accountId,
        string passwordHash,
        CancellationToken cancellationToken)
    {
        var entity = await _dbContext.Set<AccountEntity>()
            .SingleOrDefaultAsync(x => x.Id == accountId, cancellationToken);
        if (entity is null)
            return false;

        entity.PasswordHash = passwordHash;
        await _dbContext.SaveChangesAsync(cancellationToken);
        return true;
    }

    public async Task<bool> Deactivate(
        Guid accountId,
        CancellationToken cancellationToken)
    {
        var entity = await _dbContext.Set<AccountEntity>()
            .SingleOrDefaultAsync(x => x.Id == accountId, cancellationToken);
        if (entity is null)
            return false;

        entity.Status = AccountStatus.Deactivated;
        await _dbContext.SaveChangesAsync(cancellationToken);
        return true;
    }

    private static IamOrdersAccountModel ToModel(AccountEntity entity)
        => new(
            entity.Id,
            entity.CompanyName,
            entity.Login,
            entity.Role.ToString(),
            entity.Status == AccountStatus.Active);
}
