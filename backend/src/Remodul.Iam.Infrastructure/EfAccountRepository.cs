using Microsoft.EntityFrameworkCore;
using Remodul.Iam.Application.Ports;
using Remodul.Iam.Domain;

namespace Remodul.Iam.Infrastructure;

public sealed class EfAccountRepository(DbContext dbContext) : IAccountRepository
{
    private readonly DbContext _dbContext = dbContext;
    private DbSet<AccountEntity> Accounts => _dbContext.Set<AccountEntity>();

    public async Task<Account?> GetByLogin(string login, CancellationToken cancellationToken)
    {
        var entity = await Accounts
            .AsNoTracking()
            .SingleOrDefaultAsync(x => x.Login == login, cancellationToken);

        return entity is null
            ? null
            : new Account(
                id: entity.Id,
                companyName: entity.CompanyName,
                login: entity.Login,
                role: entity.Role,
                accountKind: entity.AccountKind,
                status: entity.Status,
                passwordHash: entity.PasswordHash);
    }

    public async Task<Account?> GetById(Guid accountId, CancellationToken cancellationToken)
    {
        var entity = await Accounts
            .AsNoTracking()
            .SingleOrDefaultAsync(x => x.Id == accountId, cancellationToken);

        return entity is null
            ? null
            : new Account(
                id: entity.Id,
                companyName: entity.CompanyName,
                login: entity.Login,
                role: entity.Role,
                accountKind: entity.AccountKind,
                status: entity.Status,
                passwordHash: entity.PasswordHash);
    }

    public Task<bool> AnyByLogin(string login, CancellationToken cancellationToken)
        => Accounts.AsNoTracking().AnyAsync(x => x.Login == login, cancellationToken);

    public Task<bool> AnyByRole(AccountRole role, CancellationToken cancellationToken)
        => Accounts.AsNoTracking().AnyAsync(x => x.Role == role, cancellationToken);

    public async Task<IReadOnlyList<Account>> ListAll(CancellationToken cancellationToken)
    {
        var entities = await Accounts
            .AsNoTracking()
            .OrderBy(x => x.CompanyName)
            .ToListAsync(cancellationToken);

        return entities
            .Select(entity => new Account(
                id: entity.Id,
                companyName: entity.CompanyName,
                login: entity.Login,
                role: entity.Role,
                accountKind: entity.AccountKind,
                status: entity.Status,
                passwordHash: entity.PasswordHash))
            .ToList();
    }

    public async Task Add(Account account, CancellationToken cancellationToken)
    {
        Accounts.Add(new AccountEntity
        {
            Id = account.Id,
            CompanyName = account.CompanyName,
            Login = account.Login,
            PasswordHash = account.PasswordHash,
            Role = account.Role,
            AccountKind = account.AccountKind,
            Status = account.Status,
        });

        await _dbContext.SaveChangesAsync(cancellationToken);
    }

    public async Task Update(Account account, CancellationToken cancellationToken)
    {
        var entity = await Accounts
            .SingleOrDefaultAsync(x => x.Id == account.Id, cancellationToken);

        if (entity is null)
            throw new InvalidOperationException($"Account '{account.Id}' not found.");

        entity.CompanyName = account.CompanyName;
        entity.Login = account.Login;
        entity.PasswordHash = account.PasswordHash;
        entity.Role = account.Role;
        entity.AccountKind = account.AccountKind;
        entity.Status = account.Status;

        await _dbContext.SaveChangesAsync(cancellationToken);
    }
}
