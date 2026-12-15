using Remodul.Collaboration.Application.Dashboard;

namespace Remodul.Collaboration.Application.Ports;

public interface IDashboardEventRepository
{
    Task Add(DashboardEvent dashboardEvent, CancellationToken cancellationToken);
    Task<IReadOnlyList<DashboardEvent>> ListByAccountId(Guid accountId, CancellationToken cancellationToken);
}

