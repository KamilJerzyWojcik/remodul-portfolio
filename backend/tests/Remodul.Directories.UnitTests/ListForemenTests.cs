using Remodul.Directories.Application.Contractor;
using Remodul.Directories.Application.Ports;
using Remodul.Directories.Domain;

namespace Remodul.Directories.UnitTests;

public sealed class ListForemenTests
{
    [Fact]
    public async Task Returns_empty_list_for_empty_contractor_id()
    {
        var useCase = new ListForemen(new InMemoryForemanRepository());

        var result = await useCase.Handle(Guid.Empty, CancellationToken.None);

        Assert.Empty(result);
    }

    [Fact]
    public async Task Returns_mapped_items_for_given_contractor()
    {
        var repo = new InMemoryForemanRepository();
        var contractorId = Guid.NewGuid();
        repo.Seed(new Foreman(Guid.NewGuid(), contractorId, "Jan", "Kowalski", "111"));
        repo.Seed(new Foreman(Guid.NewGuid(), Guid.NewGuid(), "Adam", "Nowak", "222"));

        var useCase = new ListForemen(repo);

        var result = await useCase.Handle(contractorId, CancellationToken.None);

        var item = Assert.Single(result);
        Assert.Equal("Jan", item.FirstName);
        Assert.Equal("Kowalski", item.LastName);
        Assert.Equal("111", item.Phone);
    }

    private sealed class InMemoryForemanRepository : IForemanRepository
    {
        private readonly List<Foreman> _items = [];

        public void Seed(Foreman foreman) => _items.Add(foreman);

        public Task Add(Foreman foreman, CancellationToken cancellationToken)
        {
            _items.Add(foreman);
            return Task.CompletedTask;
        }

        public Task<IReadOnlyList<Foreman>> ListByContractorAccountId(Guid contractorAccountId, CancellationToken cancellationToken)
            => Task.FromResult<IReadOnlyList<Foreman>>(_items.Where(x => x.ContractorAccountId == contractorAccountId).ToList());
    }
}
