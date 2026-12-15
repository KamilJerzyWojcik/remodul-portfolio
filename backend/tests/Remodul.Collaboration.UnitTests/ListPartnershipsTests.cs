using Remodul.Collaboration.Application.Admin;
using Remodul.Collaboration.Application.Ports;
using Remodul.Collaboration.Domain;

namespace Remodul.Collaboration.UnitTests;

public sealed class ListPartnershipsTests
{
    [Fact]
    public async Task Returns_all_partnerships_without_filtering()
    {
        var repo = new InMemoryPartnershipRepository();
        var first = new Partnership(Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), isArchived: false);
        var second = new Partnership(Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), isArchived: true);
        repo.Seed(first);
        repo.Seed(second);

        var useCase = new ListPartnerships(repo);

        var result = await useCase.Handle(CancellationToken.None);

        Assert.Equal(2, result.Count);
        Assert.Contains(result, x => x.PartnershipId == first.Id && !x.IsArchived);
        Assert.Contains(result, x => x.PartnershipId == second.Id && x.IsArchived);
    }

    private sealed class InMemoryPartnershipRepository : IPartnershipRepository
    {
        private readonly List<Partnership> _items = [];

        public void Seed(Partnership partnership) => _items.Add(partnership);

        public Task<bool> AnyByPair(Guid clientAccountId, Guid contractorAccountId, CancellationToken cancellationToken)
            => Task.FromResult(_items.Any(x => x.ClientAccountId == clientAccountId && x.ContractorAccountId == contractorAccountId));

        public Task<Partnership?> GetById(Guid partnershipId, CancellationToken cancellationToken)
            => Task.FromResult(_items.SingleOrDefault(x => x.Id == partnershipId));

        public Task<IReadOnlyList<Partnership>> ListAll(CancellationToken cancellationToken)
            => Task.FromResult<IReadOnlyList<Partnership>>(_items.ToList());

        public Task Add(Partnership partnership, CancellationToken cancellationToken)
        {
            _items.Add(partnership);
            return Task.CompletedTask;
        }

        public Task Update(Partnership partnership, CancellationToken cancellationToken)
            => Task.CompletedTask;
    }
}
