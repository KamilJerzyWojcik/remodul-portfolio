using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.ExecutorCompanies;

namespace Remodul.Api.UnitTests;

public sealed class ListExecutorCompaniesQueryHandlerTests
{
    [Fact]
    public async Task Handle_returns_forbidden_when_actor_not_specialist()
    {
        var handler = new ListExecutorCompaniesQueryHandler(new FakeRepository());

        var result = await handler.Handle(
            new ListExecutorCompaniesQuery(new OrdersV2ActorContext(Guid.NewGuid(), "Koordynator", Guid.NewGuid())),
            CancellationToken.None);

        Assert.True(result.IsForbidden);
        Assert.Equal("Koordynator", result.Role);
        Assert.Empty(result.Companies);
    }

    [Fact]
    public async Task Handle_returns_executor_companies_for_specialist()
    {
        var tenantId = Guid.NewGuid();
        var handler = new ListExecutorCompaniesQueryHandler(new FakeRepository(
        [
            new ExecutorCompanyReadModel(Guid.Parse("11111111-1111-1111-1111-111111111111"), "A"),
            new ExecutorCompanyReadModel(Guid.Parse("22222222-2222-2222-2222-222222222222"), "B"),
        ]));

        var result = await handler.Handle(
            new ListExecutorCompaniesQuery(new OrdersV2ActorContext(Guid.NewGuid(), "Specjalista", tenantId)),
            CancellationToken.None);

        Assert.False(result.IsForbidden);
        Assert.Equal(2, result.Companies.Count);
        Assert.Equal("A", result.Companies[0].CompanyName);
    }

    private sealed class FakeRepository(IReadOnlyList<ExecutorCompanyReadModel>? items = null) : IExecutorCompanyReadRepository
    {
        public Task<IReadOnlyList<ExecutorCompanyReadModel>> ListActiveForClientTenant(Guid tenantAccountId, CancellationToken ct)
            => Task.FromResult(items ?? (IReadOnlyList<ExecutorCompanyReadModel>)[]);
    }
}
