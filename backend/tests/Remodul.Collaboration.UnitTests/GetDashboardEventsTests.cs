using Remodul.Collaboration.Application.Dashboard;
using Remodul.Collaboration.Application.Ports;

namespace Remodul.Collaboration.UnitTests;

public sealed class GetDashboardEventsTests
{
    [Fact]
    public async Task Returns_events_from_repository_for_given_account()
    {
        var accountId = Guid.NewGuid();
        var otherAccountId = Guid.NewGuid();

        var repo = new InMemoryDashboardEventRepository();
        repo.Seed(new DashboardEvent(Guid.NewGuid(), accountId, DateTimeOffset.UtcNow, DashboardEventType.ContractAccepted, "{}"));
        repo.Seed(new DashboardEvent(Guid.NewGuid(), otherAccountId, DateTimeOffset.UtcNow, DashboardEventType.ContractNeedsAcceptance, "{}"));

        var useCase = new GetDashboardEvents(repo);

        var result = await useCase.Handle(accountId, CancellationToken.None);

        Assert.Single(result);
        Assert.Equal(accountId, result[0].AccountId);
        Assert.Equal(DashboardEventType.ContractAccepted, result[0].EventType);
    }

    private sealed class InMemoryDashboardEventRepository : IDashboardEventRepository
    {
        private readonly List<DashboardEvent> _items = [];

        public void Seed(DashboardEvent dashboardEvent) => _items.Add(dashboardEvent);

        public Task Add(DashboardEvent dashboardEvent, CancellationToken cancellationToken)
        {
            _items.Add(dashboardEvent);
            return Task.CompletedTask;
        }

        public Task<IReadOnlyList<DashboardEvent>> ListByAccountId(Guid accountId, CancellationToken cancellationToken)
            => Task.FromResult<IReadOnlyList<DashboardEvent>>(_items.Where(x => x.AccountId == accountId).ToList());
    }
}
