using Microsoft.EntityFrameworkCore;
using Remodul.Collaboration.Application.Ports;
using Remodul.Collaboration.Domain;

namespace Remodul.Collaboration.Infrastructure;

public sealed class EfPartnershipRepository(DbContext dbContext) : IPartnershipRepository
{
    private readonly DbContext _dbContext = dbContext;
    private DbSet<PartnershipEntity> Partnerships => _dbContext.Set<PartnershipEntity>();

    public Task<bool> AnyByPair(Guid clientAccountId, Guid contractorAccountId, CancellationToken cancellationToken)
        => Partnerships.AsNoTracking().AnyAsync(
            x => x.ClientAccountId == clientAccountId && x.ContractorAccountId == contractorAccountId,
            cancellationToken);

    public async Task<Partnership?> GetById(Guid partnershipId, CancellationToken cancellationToken)
    {
        var entity = await Partnerships
            .AsNoTracking()
            .SingleOrDefaultAsync(x => x.Id == partnershipId, cancellationToken);

        return entity is null
            ? null
            : new Partnership(entity.Id, entity.ClientAccountId, entity.ContractorAccountId, entity.IsArchived);
    }

    public async Task<IReadOnlyList<Partnership>> ListAll(CancellationToken cancellationToken)
    {
        var entities = await Partnerships
            .AsNoTracking()
            .OrderBy(x => x.ClientAccountId)
            .ThenBy(x => x.ContractorAccountId)
            .ToListAsync(cancellationToken);

        return entities
            .Select(x => new Partnership(x.Id, x.ClientAccountId, x.ContractorAccountId, x.IsArchived))
            .ToList();
    }

    public async Task Add(Partnership partnership, CancellationToken cancellationToken)
    {
        Partnerships.Add(new PartnershipEntity
        {
            Id = partnership.Id,
            ClientAccountId = partnership.ClientAccountId,
            ContractorAccountId = partnership.ContractorAccountId,
            IsArchived = partnership.IsArchived,
        });

        await _dbContext.SaveChangesAsync(cancellationToken);
    }

    public async Task Update(Partnership partnership, CancellationToken cancellationToken)
    {
        var entity = await Partnerships.SingleOrDefaultAsync(x => x.Id == partnership.Id, cancellationToken);
        if (entity is null)
            throw new InvalidOperationException($"Partnership '{partnership.Id}' not found.");

        entity.IsArchived = partnership.IsArchived;

        await _dbContext.SaveChangesAsync(cancellationToken);
    }
}

