using Remodul.Collaboration.Application.Contracts;
using Remodul.Collaboration.Application.Ports;
using Remodul.Collaboration.Domain;

namespace Remodul.Collaboration.UnitTests;

public sealed class GetContractHistoryTests
{
    [Fact]
    public async Task Returns_success_with_history_entries_for_participant()
    {
        var partnershipId = Guid.NewGuid();
        var clientId = Guid.NewGuid();
        var contractorId = Guid.NewGuid();
        var contractId = Guid.NewGuid();

        var partnerships = new InMemoryPartnershipRepository();
        partnerships.Seed(new Partnership(partnershipId, clientId, contractorId, isArchived: false));

        var contracts = new InMemoryContractRepository();
        contracts.Seed(new DemolitionContract(
            id: contractId,
            partnershipId: partnershipId,
            status: ContractStatus.Active,
            templateDayOfWeek: 1,
            arrivalFrom: new TimeOnly(7, 0),
            arrivalTo: new TimeOnly(8, 0),
            leadTimeDays: 7,
            cancellationFreeDays: DemolitionContract.DefaultCancellationFreeDays,
            deviationsRequireJustification: DemolitionContract.DefaultDeviationsRequireJustification,
            pendingAcceptanceByRole: PartyRole.None));

        var history = new InMemoryHistoryRepository();
        history.Seed(new ContractHistoryEntry(
            EntryId: Guid.NewGuid(),
            ContractId: contractId,
            OccurredAt: new DateTimeOffset(2026, 2, 23, 0, 0, 0, TimeSpan.Zero),
            EntryType: ContractHistoryEntryType.ContractCreated,
            ActorRole: PartyRole.Client,
            Field: null,
            OldValue: null,
            NewValue: null));

        var useCase = new GetContractHistory(partnerships, contracts, history);

        var result = await useCase.Handle(new GetContractHistoryCommand(clientId, PartyRole.Client, contractId), CancellationToken.None);

        var success = Assert.IsType<GetContractHistoryResult.Success>(result);
        Assert.Single(success.Entries);
        Assert.Equal(contractId, success.Entries[0].ContractId);
    }

    [Fact]
    public async Task Returns_invalid_request_for_empty_caller_account()
    {
        var useCase = new GetContractHistory(
            new InMemoryPartnershipRepository(),
            new InMemoryContractRepository(),
            new InMemoryHistoryRepository());

        var result = await useCase.Handle(new GetContractHistoryCommand(Guid.Empty, PartyRole.Client, Guid.NewGuid()), CancellationToken.None);

        Assert.IsType<GetContractHistoryResult.InvalidRequest>(result);
    }

    [Fact]
    public async Task Returns_invalid_request_for_none_role()
    {
        var useCase = new GetContractHistory(
            new InMemoryPartnershipRepository(),
            new InMemoryContractRepository(),
            new InMemoryHistoryRepository());

        var result = await useCase.Handle(new GetContractHistoryCommand(Guid.NewGuid(), PartyRole.None, Guid.NewGuid()), CancellationToken.None);

        Assert.IsType<GetContractHistoryResult.InvalidRequest>(result);
    }

    [Fact]
    public async Task Returns_contract_not_found_when_contract_does_not_exist()
    {
        var useCase = new GetContractHistory(
            new InMemoryPartnershipRepository(),
            new InMemoryContractRepository(),
            new InMemoryHistoryRepository());

        var result = await useCase.Handle(new GetContractHistoryCommand(Guid.NewGuid(), PartyRole.Client, Guid.NewGuid()), CancellationToken.None);

        Assert.IsType<GetContractHistoryResult.ContractNotFound>(result);
    }

    [Fact]
    public async Task Returns_partnership_not_found_when_contract_has_orphan_partnership()
    {
        var contracts = new InMemoryContractRepository();
        contracts.Seed(new DemolitionContract(
            id: Guid.NewGuid(),
            partnershipId: Guid.NewGuid(),
            status: ContractStatus.Active,
            templateDayOfWeek: 1,
            arrivalFrom: new TimeOnly(7, 0),
            arrivalTo: new TimeOnly(8, 0),
            leadTimeDays: 7,
            cancellationFreeDays: DemolitionContract.DefaultCancellationFreeDays,
            deviationsRequireJustification: DemolitionContract.DefaultDeviationsRequireJustification,
            pendingAcceptanceByRole: PartyRole.None));

        var useCase = new GetContractHistory(
            new InMemoryPartnershipRepository(),
            contracts,
            new InMemoryHistoryRepository());

        var result = await useCase.Handle(new GetContractHistoryCommand(Guid.NewGuid(), PartyRole.Client, contracts.All[0].Id), CancellationToken.None);

        Assert.IsType<GetContractHistoryResult.PartnershipNotFound>(result);
    }

    [Fact]
    public async Task Returns_not_authorized_when_caller_is_not_participant()
    {
        var partnershipId = Guid.NewGuid();
        var clientId = Guid.NewGuid();
        var contractorId = Guid.NewGuid();
        var outsiderId = Guid.NewGuid();
        var contractId = Guid.NewGuid();

        var partnerships = new InMemoryPartnershipRepository();
        partnerships.Seed(new Partnership(partnershipId, clientId, contractorId, isArchived: false));

        var contracts = new InMemoryContractRepository();
        contracts.Seed(new DemolitionContract(
            id: contractId,
            partnershipId: partnershipId,
            status: ContractStatus.Active,
            templateDayOfWeek: 1,
            arrivalFrom: new TimeOnly(7, 0),
            arrivalTo: new TimeOnly(8, 0),
            leadTimeDays: 7,
            cancellationFreeDays: DemolitionContract.DefaultCancellationFreeDays,
            deviationsRequireJustification: DemolitionContract.DefaultDeviationsRequireJustification,
            pendingAcceptanceByRole: PartyRole.None));

        var useCase = new GetContractHistory(partnerships, contracts, new InMemoryHistoryRepository());

        var result = await useCase.Handle(new GetContractHistoryCommand(outsiderId, PartyRole.Client, contractId), CancellationToken.None);

        Assert.IsType<GetContractHistoryResult.NotAuthorized>(result);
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

    private sealed class InMemoryContractRepository : IContractRepository
    {
        private readonly List<DemolitionContract> _items = [];

        public IReadOnlyList<DemolitionContract> All => _items;

        public void Seed(DemolitionContract contract) => _items.Add(contract);

        public Task<DemolitionContract?> GetById(Guid contractId, CancellationToken cancellationToken)
            => Task.FromResult(_items.SingleOrDefault(x => x.Id == contractId));

        public Task<DemolitionContract?> GetByPartnershipId(Guid partnershipId, CancellationToken cancellationToken)
            => Task.FromResult(_items.SingleOrDefault(x => x.PartnershipId == partnershipId));

        public Task Add(DemolitionContract contract, CancellationToken cancellationToken)
        {
            _items.Add(contract);
            return Task.CompletedTask;
        }

        public Task Update(DemolitionContract contract, CancellationToken cancellationToken)
            => Task.CompletedTask;
    }

    private sealed class InMemoryHistoryRepository : IContractHistoryRepository
    {
        private readonly List<ContractHistoryEntry> _items = [];

        public void Seed(ContractHistoryEntry entry) => _items.Add(entry);

        public Task AddMany(IReadOnlyList<ContractHistoryEntry> entries, CancellationToken cancellationToken)
        {
            _items.AddRange(entries);
            return Task.CompletedTask;
        }

        public Task<IReadOnlyList<ContractHistoryEntry>> ListByContractId(Guid contractId, CancellationToken cancellationToken)
            => Task.FromResult<IReadOnlyList<ContractHistoryEntry>>(_items.Where(x => x.ContractId == contractId).ToList());
    }
}
