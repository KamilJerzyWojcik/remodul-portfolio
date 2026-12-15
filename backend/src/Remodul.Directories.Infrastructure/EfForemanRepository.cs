using Microsoft.EntityFrameworkCore;
using Remodul.Directories.Application.Ports;
using Remodul.Directories.Domain;

namespace Remodul.Directories.Infrastructure;

public sealed class EfForemanRepository(DbContext dbContext) : IForemanRepository
{
    private readonly DbContext _dbContext = dbContext;
    private DbSet<ForemanEntity> Foremen => _dbContext.Set<ForemanEntity>();

    public async Task Add(Foreman foreman, CancellationToken cancellationToken)
    {
        Foremen.Add(new ForemanEntity
        {
            Id = foreman.Id,
            ContractorAccountId = foreman.ContractorAccountId,
            FirstName = foreman.FirstName,
            LastName = foreman.LastName,
            Phone = foreman.Phone,
        });

        await _dbContext.SaveChangesAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<Foreman>> ListByContractorAccountId(Guid contractorAccountId, CancellationToken cancellationToken)
    {
        var entities = await Foremen
            .AsNoTracking()
            .Where(x => x.ContractorAccountId == contractorAccountId)
            .OrderBy(x => x.LastName)
            .ThenBy(x => x.FirstName)
            .ToListAsync(cancellationToken);

        return entities
            .Select(x => new Foreman(
                id: x.Id,
                contractorAccountId: x.ContractorAccountId,
                firstName: x.FirstName,
                lastName: x.LastName,
                phone: x.Phone))
            .ToList();
    }
}

