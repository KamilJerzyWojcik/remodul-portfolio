using Microsoft.EntityFrameworkCore;
using Remodul.Directories.Application.Ports;

namespace Remodul.Directories.Infrastructure;

public sealed class EfForemanBookingRepository(DbContext dbContext) : IForemanBookingRepository
{
    private readonly DbContext _dbContext = dbContext;
    private DbSet<ForemanBookingEntity> ForemanBookings => _dbContext.Set<ForemanBookingEntity>();
    private DbSet<ForemanEntity> Foremen => _dbContext.Set<ForemanEntity>();

    public async Task Add(Guid foremanId, DateOnly date, CancellationToken cancellationToken)
    {
        ForemanBookings.Add(new ForemanBookingEntity
        {
            Id = Guid.NewGuid(),
            ForemanId = foremanId,
            Date = date,
        });

        await _dbContext.SaveChangesAsync(cancellationToken);
    }

    public async Task<IReadOnlySet<Guid>> ListBookedForemanIds(Guid contractorAccountId, DateOnly date, CancellationToken cancellationToken)
    {
        var bookedIds = await (
            from booking in ForemanBookings.AsNoTracking()
            join foreman in Foremen.AsNoTracking() on booking.ForemanId equals foreman.Id
            where foreman.ContractorAccountId == contractorAccountId && booking.Date == date
            select booking.ForemanId
        ).Distinct().ToListAsync(cancellationToken);

        return bookedIds.ToHashSet();
    }
}

