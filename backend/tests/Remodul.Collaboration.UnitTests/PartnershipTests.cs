using Remodul.Collaboration.Application.Admin;
using Remodul.Collaboration.Application.Ports;
using Remodul.Collaboration.Domain;
using Remodul.Iam.Application.Ports;

namespace Remodul.Collaboration.UnitTests;

public sealed class PartnershipTests
{
    [Fact]
    public void Archive_and_restore_are_idempotent()
    {
        var partnership = new Partnership(
            id: Guid.NewGuid(),
            clientAccountId: Guid.NewGuid(),
            contractorAccountId: Guid.NewGuid(),
            isArchived: false);

        partnership.Archive();
        Assert.True(partnership.IsArchived);

        partnership.Archive();
        Assert.True(partnership.IsArchived);

        partnership.Restore();
        Assert.False(partnership.IsArchived);

        partnership.Restore();
        Assert.False(partnership.IsArchived);
    }

    [Fact]
    public async Task Create_partnership_returns_pair_already_exists_when_duplicate()
    {
        var repo = new InMemoryPartnershipRepository();
        var clientId = Guid.NewGuid();
        var contractorId = Guid.NewGuid();
        var accounts = ValidPartnershipAccounts(clientId, contractorId);
        repo.Seed(new Partnership(Guid.NewGuid(), clientId, contractorId, isArchived: false));

        var useCase = new CreatePartnership(repo, accounts);

        var result = await useCase.Handle(new CreatePartnershipCommand(clientId, contractorId), CancellationToken.None);

        Assert.IsType<CreatePartnershipResult.PairAlreadyExists>(result);
    }

    [Fact]
    public async Task Create_partnership_creates_when_pair_is_unique()
    {
        var repo = new InMemoryPartnershipRepository();
        var clientId = Guid.NewGuid();
        var contractorId = Guid.NewGuid();
        var accounts = ValidPartnershipAccounts(clientId, contractorId);

        var useCase = new CreatePartnership(repo, accounts);

        var result = await useCase.Handle(new CreatePartnershipCommand(clientId, contractorId), CancellationToken.None);

        var success = Assert.IsType<CreatePartnershipResult.Success>(result);
        Assert.NotEqual(Guid.Empty, success.Response.PartnershipId);

        var created = Assert.Single(repo.All, x => x.Id == success.Response.PartnershipId);
        Assert.Equal(clientId, created.ClientAccountId);
        Assert.Equal(contractorId, created.ContractorAccountId);
        Assert.False(created.IsArchived);
    }

    [Fact]
    public async Task Create_partnership_rejects_invalid_role_pair()
    {
        var repo = new InMemoryPartnershipRepository();
        var clientId = Guid.NewGuid();
        var contractorId = Guid.NewGuid();
        var accounts = new FakeIamAccountContextReadPort(
            [
                new IamAccountContextReadModel(clientId, "Contractor", IamAccountKind.TenantOwner, IsActive: true),
                new IamAccountContextReadModel(contractorId, "Client", IamAccountKind.TenantOwner, IsActive: true),
            ]);

        var useCase = new CreatePartnership(repo, accounts);

        var result = await useCase.Handle(new CreatePartnershipCommand(clientId, contractorId), CancellationToken.None);

        Assert.IsType<CreatePartnershipResult.InvalidRolePair>(result);
        Assert.Empty(repo.All);
    }

    [Fact]
    public async Task Archive_and_restore_partnership_changes_archived_flag()
    {
        var repo = new InMemoryPartnershipRepository();
        var partnershipId = Guid.NewGuid();
        repo.Seed(new Partnership(partnershipId, Guid.NewGuid(), Guid.NewGuid(), isArchived: false));

        var archive = new ArchivePartnership(repo);
        var restore = new RestorePartnership(repo);

        var archived = await archive.Handle(new ArchivePartnershipCommand(partnershipId), CancellationToken.None);
        Assert.IsType<ArchivePartnershipResult.Success>(archived);
        Assert.True(Assert.Single(repo.All, x => x.Id == partnershipId).IsArchived);

        var restored = await restore.Handle(new RestorePartnershipCommand(partnershipId), CancellationToken.None);
        Assert.IsType<RestorePartnershipResult.Success>(restored);
        Assert.False(Assert.Single(repo.All, x => x.Id == partnershipId).IsArchived);
    }

    private sealed class InMemoryPartnershipRepository : IPartnershipRepository
    {
        private readonly List<Partnership> _items = [];

        public IReadOnlyList<Partnership> All => _items;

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
        {
            var index = _items.FindIndex(x => x.Id == partnership.Id);
            if (index < 0) throw new InvalidOperationException("Partnership not found.");
            _items[index] = partnership;
            return Task.CompletedTask;
        }
    }

    private static FakeIamAccountContextReadPort ValidPartnershipAccounts(Guid clientId, Guid contractorId)
        => new(
            [
                new IamAccountContextReadModel(clientId, "Client", IamAccountKind.TenantOwner, IsActive: true),
                new IamAccountContextReadModel(contractorId, "Contractor", IamAccountKind.TenantOwner, IsActive: true),
            ]);

    private sealed class FakeIamAccountContextReadPort(IReadOnlyList<IamAccountContextReadModel> accounts) : IIamAccountContextReadPort
    {
        public Task<IamAccountContextReadModel?> GetById(Guid accountId, CancellationToken cancellationToken)
            => Task.FromResult(accounts.SingleOrDefault(account => account.AccountId == accountId));
    }
}
