using Microsoft.EntityFrameworkCore;
using Remodul.Collaboration.Application.Contracts;
using Remodul.Collaboration.Application.Ports;

namespace Remodul.Collaboration.Infrastructure;

public sealed class EfContractHistoryRepository(DbContext dbContext) : IContractHistoryRepository
{
    private readonly DbContext _dbContext = dbContext;
    private DbSet<ContractHistoryEntity> ContractHistory => _dbContext.Set<ContractHistoryEntity>();

    public async Task AddMany(IReadOnlyList<ContractHistoryEntry> entries, CancellationToken cancellationToken)
    {
        foreach (var entry in entries)
        {
            ContractHistory.Add(new ContractHistoryEntity
            {
                Id = entry.EntryId,
                ContractId = entry.ContractId,
                OccurredAt = entry.OccurredAt,
                EntryType = entry.EntryType,
                ActorRole = entry.ActorRole,
                Field = entry.Field,
                OldValue = entry.OldValue,
                NewValue = entry.NewValue,
            });
        }

        await _dbContext.SaveChangesAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<ContractHistoryEntry>> ListByContractId(Guid contractId, CancellationToken cancellationToken)
    {
        var entities = await ContractHistory
            .AsNoTracking()
            .Where(x => x.ContractId == contractId)
            .OrderBy(x => x.OccurredAt)
            .ToListAsync(cancellationToken);

        return entities
            .Select(x => new ContractHistoryEntry(
                EntryId: x.Id,
                ContractId: x.ContractId,
                OccurredAt: x.OccurredAt,
                EntryType: x.EntryType,
                ActorRole: x.ActorRole,
                Field: x.Field,
                OldValue: x.OldValue,
                NewValue: x.NewValue))
            .ToList();
    }
}

