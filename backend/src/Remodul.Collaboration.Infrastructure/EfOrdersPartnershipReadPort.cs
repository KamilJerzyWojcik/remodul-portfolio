using Microsoft.EntityFrameworkCore;
using Remodul.Collaboration.Application.Ports;
using Remodul.Collaboration.Domain;

namespace Remodul.Collaboration.Infrastructure;

public sealed class EfOrdersPartnershipReadPort(DbContext dbContext) : IOrdersPartnershipReadPort
{
    private readonly DbContext _dbContext = dbContext;

    public async Task<IReadOnlyList<Guid>> ListActiveContractorAccountIdsForClient(Guid clientAccountId, CancellationToken cancellationToken)
    {
        var contractorIds = await _dbContext.Set<PartnershipEntity>()
            .AsNoTracking()
            .Where(x => x.ClientAccountId == clientAccountId && !x.IsArchived)
            .Select(x => x.ContractorAccountId)
            .Distinct()
            .ToListAsync(cancellationToken);

        return contractorIds;
    }

    public Task<bool> HasActivePartnership(Guid clientAccountId, Guid contractorAccountId, CancellationToken cancellationToken)
        => _dbContext.Set<PartnershipEntity>()
            .AsNoTracking()
            .AnyAsync(
                x => x.ClientAccountId == clientAccountId
                     && x.ContractorAccountId == contractorAccountId
                     && !x.IsArchived,
                cancellationToken);

    public Task<bool> HasActiveContract(Guid clientAccountId, Guid contractorAccountId, CancellationToken cancellationToken)
        => (
            from partnership in _dbContext.Set<PartnershipEntity>().AsNoTracking()
            join contract in _dbContext.Set<ContractEntity>().AsNoTracking() on partnership.Id equals contract.PartnershipId
            where partnership.ClientAccountId == clientAccountId
                  && partnership.ContractorAccountId == contractorAccountId
                  && !partnership.IsArchived
                  && contract.Status == ContractStatus.Active
            select contract.Id)
            .AnyAsync(cancellationToken);

    public async Task<IReadOnlyList<OrdersActiveContractReadModel>> ListActiveContractsForClient(Guid clientAccountId, CancellationToken cancellationToken)
        => await (
            from partnership in _dbContext.Set<PartnershipEntity>().AsNoTracking()
            join contract in _dbContext.Set<ContractEntity>().AsNoTracking() on partnership.Id equals contract.PartnershipId
            where partnership.ClientAccountId == clientAccountId
                  && !partnership.IsArchived
                  && contract.Status == ContractStatus.Active
            select new OrdersActiveContractReadModel(partnership.ContractorAccountId, contract.LeadTimeDays))
            .Distinct()
            .ToListAsync(cancellationToken);

    public async Task<OrdersActiveContractReadModel?> GetActiveContract(Guid clientAccountId, Guid contractorAccountId, CancellationToken cancellationToken)
        => await (
            from partnership in _dbContext.Set<PartnershipEntity>().AsNoTracking()
            join contract in _dbContext.Set<ContractEntity>().AsNoTracking() on partnership.Id equals contract.PartnershipId
            where partnership.ClientAccountId == clientAccountId
                  && partnership.ContractorAccountId == contractorAccountId
                  && !partnership.IsArchived
                  && contract.Status == ContractStatus.Active
            select new OrdersActiveContractReadModel(partnership.ContractorAccountId, contract.LeadTimeDays))
            .SingleOrDefaultAsync(cancellationToken);
}
