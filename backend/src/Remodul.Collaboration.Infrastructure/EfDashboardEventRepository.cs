using Microsoft.EntityFrameworkCore;
using Remodul.Collaboration.Application.Dashboard;
using Remodul.Collaboration.Application.Ports;

namespace Remodul.Collaboration.Infrastructure;

public sealed class EfDashboardEventRepository(DbContext dbContext) : IDashboardEventRepository
{
    private readonly DbContext _dbContext = dbContext;
    private DbSet<DashboardEventEntity> DashboardEvents => _dbContext.Set<DashboardEventEntity>();

    public async Task Add(DashboardEvent dashboardEvent, CancellationToken cancellationToken)
    {
        DashboardEvents.Add(new DashboardEventEntity
        {
            Id = dashboardEvent.EventId,
            AccountId = dashboardEvent.AccountId,
            OccurredAt = dashboardEvent.OccurredAt,
            EventType = dashboardEvent.EventType,
            PayloadJson = dashboardEvent.PayloadJson,
        });

        await _dbContext.SaveChangesAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<DashboardEvent>> ListByAccountId(Guid accountId, CancellationToken cancellationToken)
    {
        var entities = await DashboardEvents
            .AsNoTracking()
            .Where(x => x.AccountId == accountId)
            .OrderByDescending(x => x.OccurredAt)
            .Take(50)
            .ToListAsync(cancellationToken);

        return entities
            .Select(x => new DashboardEvent(
                EventId: x.Id,
                AccountId: x.AccountId,
                OccurredAt: x.OccurredAt,
                EventType: x.EventType,
                PayloadJson: x.PayloadJson))
            .ToList();
    }
}

