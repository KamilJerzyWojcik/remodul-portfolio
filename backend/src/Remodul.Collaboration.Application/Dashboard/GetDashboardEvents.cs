using Remodul.Collaboration.Application.Ports;

namespace Remodul.Collaboration.Application.Dashboard;

public sealed class GetDashboardEvents(IDashboardEventRepository dashboardEvents)
{
    private readonly IDashboardEventRepository _dashboardEvents = dashboardEvents;

    public Task<IReadOnlyList<DashboardEvent>> Handle(Guid accountId, CancellationToken cancellationToken)
        => _dashboardEvents.ListByAccountId(accountId, cancellationToken);
}

