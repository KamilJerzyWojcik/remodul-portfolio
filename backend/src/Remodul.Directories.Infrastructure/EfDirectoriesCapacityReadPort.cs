using Microsoft.EntityFrameworkCore;
using Remodul.Directories.Application.Ports;

namespace Remodul.Directories.Infrastructure;

public sealed class EfDirectoriesCapacityReadPort(DbContext dbContext) : IDirectoriesCapacityReadPort
{
    private readonly DbContext _dbContext = dbContext;

    public Task<int> GetForemenCount(Guid contractorAccountId, CancellationToken cancellationToken)
        => _dbContext.Set<ForemanEntity>()
            .AsNoTracking()
            .CountAsync(x => x.ContractorAccountId == contractorAccountId, cancellationToken);

    public async Task<int> GetBookedForemenCount(Guid contractorAccountId, DateOnly date, CancellationToken cancellationToken)
        => await (
            from booking in _dbContext.Set<ForemanBookingEntity>().AsNoTracking()
            join foreman in _dbContext.Set<ForemanEntity>().AsNoTracking() on booking.ForemanId equals foreman.Id
            where foreman.ContractorAccountId == contractorAccountId && booking.Date == date
            select booking.ForemanId
        ).Distinct().CountAsync(cancellationToken);
}
