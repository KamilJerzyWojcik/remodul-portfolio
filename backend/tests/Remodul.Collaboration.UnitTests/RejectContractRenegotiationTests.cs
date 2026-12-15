using Remodul.Collaboration.Application.Contracts;
using Remodul.Collaboration.Application.Dashboard;
using Remodul.Collaboration.Application.Ports;
using Remodul.Collaboration.Domain;

namespace Remodul.Collaboration.UnitTests;

public sealed class RejectContractRenegotiationTests
{
    [Fact]
    public async Task Returns_invalid_request_for_empty_ids()
    {
        var useCase = BuildUseCase();

        var result = await useCase.Handle(new RejectContractRenegotiationCommand(Guid.Empty, PartyRole.Client, Guid.Empty), CancellationToken.None);

        Assert.IsType<RejectContractRenegotiationResult.InvalidRequest>(result);
    }

    [Fact]
    public async Task Returns_invalid_request_for_none_role()
    {
        var useCase = BuildUseCase();

        var result = await useCase.Handle(new RejectContractRenegotiationCommand(Guid.NewGuid(), PartyRole.None, Guid.NewGuid()), CancellationToken.None);

        Assert.IsType<RejectContractRenegotiationResult.InvalidRequest>(result);
    }

    [Fact]
    public async Task Returns_contract_not_found_when_contract_does_not_exist()
    {
        var useCase = BuildUseCase();

        var result = await useCase.Handle(new RejectContractRenegotiationCommand(Guid.NewGuid(), PartyRole.Client, Guid.NewGuid()), CancellationToken.None);

        Assert.IsType<RejectContractRenegotiationResult.ContractNotFound>(result);
    }

    [Fact]
    public async Task Returns_partnership_not_found_when_contract_has_orphan_partnership()
    {
        var contractRepository = new InMemoryContractRepository();
        var contract = CreateWaitingContract(partnershipId: Guid.NewGuid(), pendingAcceptanceByRole: PartyRole.Client);
        contractRepository.Seed(contract);

        var useCase = BuildUseCase(
            partnerships: new InMemoryPartnershipRepository(),
            contracts: contractRepository);

        var result = await useCase.Handle(new RejectContractRenegotiationCommand(Guid.NewGuid(), PartyRole.Client, contract.Id), CancellationToken.None);

        Assert.IsType<RejectContractRenegotiationResult.PartnershipNotFound>(result);
    }

    [Fact]
    public async Task Returns_partnership_archived_when_partnership_is_archived()
    {
        var clientId = Guid.NewGuid();
        var contractorId = Guid.NewGuid();
        var partnership = new Partnership(Guid.NewGuid(), clientId, contractorId, isArchived: true);
        var contract = CreateWaitingContract(partnership.Id, pendingAcceptanceByRole: PartyRole.Client);

        var partnerships = new InMemoryPartnershipRepository();
        partnerships.Seed(partnership);

        var contracts = new InMemoryContractRepository();
        contracts.Seed(contract);

        var useCase = BuildUseCase(partnerships, contracts);

        var result = await useCase.Handle(new RejectContractRenegotiationCommand(clientId, PartyRole.Client, contract.Id), CancellationToken.None);

        Assert.IsType<RejectContractRenegotiationResult.PartnershipArchived>(result);
    }

    [Fact]
    public async Task Returns_not_authorized_when_caller_is_not_participant()
    {
        var clientId = Guid.NewGuid();
        var contractorId = Guid.NewGuid();
        var outsiderId = Guid.NewGuid();
        var partnership = new Partnership(Guid.NewGuid(), clientId, contractorId, isArchived: false);
        var contract = CreateWaitingContract(partnership.Id, pendingAcceptanceByRole: PartyRole.Client);

        var partnerships = new InMemoryPartnershipRepository();
        partnerships.Seed(partnership);

        var contracts = new InMemoryContractRepository();
        contracts.Seed(contract);

        var useCase = BuildUseCase(partnerships, contracts);

        var result = await useCase.Handle(new RejectContractRenegotiationCommand(outsiderId, PartyRole.Client, contract.Id), CancellationToken.None);

        Assert.IsType<RejectContractRenegotiationResult.NotAuthorized>(result);
    }

    [Fact]
    public async Task Returns_reject_not_allowed_when_contract_state_does_not_match()
    {
        var clientId = Guid.NewGuid();
        var contractorId = Guid.NewGuid();
        var partnership = new Partnership(Guid.NewGuid(), clientId, contractorId, isArchived: false);
        var contract = new DemolitionContract(
            id: Guid.NewGuid(),
            partnershipId: partnership.Id,
            status: ContractStatus.Active,
            templateDayOfWeek: 1,
            arrivalFrom: new TimeOnly(7, 0),
            arrivalTo: new TimeOnly(8, 0),
            leadTimeDays: 7,
            cancellationFreeDays: DemolitionContract.DefaultCancellationFreeDays,
            deviationsRequireJustification: DemolitionContract.DefaultDeviationsRequireJustification,
            pendingAcceptanceByRole: PartyRole.None);

        var partnerships = new InMemoryPartnershipRepository();
        partnerships.Seed(partnership);

        var contracts = new InMemoryContractRepository();
        contracts.Seed(contract);

        var useCase = BuildUseCase(partnerships, contracts);

        var result = await useCase.Handle(new RejectContractRenegotiationCommand(clientId, PartyRole.Client, contract.Id), CancellationToken.None);

        Assert.IsType<RejectContractRenegotiationResult.RejectNotAllowed>(result);
    }

    [Fact]
    public async Task Returns_reject_not_allowed_when_acceptance_history_is_missing()
    {
        var clientId = Guid.NewGuid();
        var contractorId = Guid.NewGuid();
        var partnership = new Partnership(Guid.NewGuid(), clientId, contractorId, isArchived: false);
        var contract = CreateWaitingContract(partnership.Id, pendingAcceptanceByRole: PartyRole.Client);

        var partnerships = new InMemoryPartnershipRepository();
        partnerships.Seed(partnership);

        var contracts = new InMemoryContractRepository();
        contracts.Seed(contract);

        var history = new InMemoryHistoryRepository();
        history.Seed(new ContractHistoryEntry(
            EntryId: Guid.NewGuid(),
            ContractId: contract.Id,
            OccurredAt: DateTimeOffset.UtcNow,
            EntryType: ContractHistoryEntryType.ContractCreated,
            ActorRole: PartyRole.Client,
            Field: null,
            OldValue: null,
            NewValue: null));

        var useCase = BuildUseCase(partnerships, contracts, history);

        var result = await useCase.Handle(new RejectContractRenegotiationCommand(clientId, PartyRole.Client, contract.Id), CancellationToken.None);

        Assert.IsType<RejectContractRenegotiationResult.RejectNotAllowed>(result);
    }

    [Fact]
    public async Task Success_sets_contract_active_writes_history_and_dashboard_event()
    {
        var now = new DateTimeOffset(2026, 2, 23, 0, 0, 0, TimeSpan.Zero);
        var timeProvider = new FrozenTimeProvider(now);

        var clientId = Guid.NewGuid();
        var contractorId = Guid.NewGuid();
        var partnership = new Partnership(Guid.NewGuid(), clientId, contractorId, isArchived: false);
        var contract = CreateWaitingContract(partnership.Id, pendingAcceptanceByRole: PartyRole.Client);

        var partnerships = new InMemoryPartnershipRepository();
        partnerships.Seed(partnership);

        var contracts = new InMemoryContractRepository();
        contracts.Seed(contract);

        var history = new InMemoryHistoryRepository();
        history.Seed(new ContractHistoryEntry(
            EntryId: Guid.NewGuid(),
            ContractId: contract.Id,
            OccurredAt: now.AddMinutes(-1),
            EntryType: ContractHistoryEntryType.ContractAccepted,
            ActorRole: PartyRole.Contractor,
            Field: null,
            OldValue: null,
            NewValue: null));

        var events = new InMemoryDashboardEventRepository();
        var useCase = new RejectContractRenegotiation(partnerships, contracts, history, events, timeProvider);

        var result = await useCase.Handle(new RejectContractRenegotiationCommand(clientId, PartyRole.Client, contract.Id), CancellationToken.None);

        Assert.IsType<RejectContractRenegotiationResult.Success>(result);
        Assert.Equal(ContractStatus.Active, contract.Status);
        Assert.Equal(PartyRole.None, contract.PendingAcceptanceByRole);

        Assert.Contains(history.All, x => x.EntryType == ContractHistoryEntryType.ContractRenegotiationRejected && x.ActorRole == PartyRole.Client);
        Assert.Contains(events.All, x => x.AccountId == contractorId && x.EventType == DashboardEventType.ContractRenegotiationRejected && x.OccurredAt == now);
    }

    private static RejectContractRenegotiation BuildUseCase(
        InMemoryPartnershipRepository? partnerships = null,
        InMemoryContractRepository? contracts = null,
        InMemoryHistoryRepository? history = null,
        InMemoryDashboardEventRepository? dashboardEvents = null,
        TimeProvider? timeProvider = null)
        => new(
            partnerships ?? new InMemoryPartnershipRepository(),
            contracts ?? new InMemoryContractRepository(),
            history ?? new InMemoryHistoryRepository(),
            dashboardEvents ?? new InMemoryDashboardEventRepository(),
            timeProvider ?? TimeProvider.System);

    private static DemolitionContract CreateWaitingContract(Guid partnershipId, PartyRole pendingAcceptanceByRole)
        => new(
            id: Guid.NewGuid(),
            partnershipId: partnershipId,
            status: ContractStatus.Waiting,
            templateDayOfWeek: 1,
            arrivalFrom: new TimeOnly(7, 0),
            arrivalTo: new TimeOnly(8, 0),
            leadTimeDays: 7,
            cancellationFreeDays: DemolitionContract.DefaultCancellationFreeDays,
            deviationsRequireJustification: DemolitionContract.DefaultDeviationsRequireJustification,
            pendingAcceptanceByRole: pendingAcceptanceByRole);

    private sealed class FrozenTimeProvider(DateTimeOffset now) : TimeProvider
    {
        private readonly DateTimeOffset _now = now;
        public override DateTimeOffset GetUtcNow() => _now;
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

        public IReadOnlyList<ContractHistoryEntry> All => _items;

        public void Seed(ContractHistoryEntry entry) => _items.Add(entry);

        public Task AddMany(IReadOnlyList<ContractHistoryEntry> entries, CancellationToken cancellationToken)
        {
            _items.AddRange(entries);
            return Task.CompletedTask;
        }

        public Task<IReadOnlyList<ContractHistoryEntry>> ListByContractId(Guid contractId, CancellationToken cancellationToken)
            => Task.FromResult<IReadOnlyList<ContractHistoryEntry>>(_items.Where(x => x.ContractId == contractId).ToList());
    }

    private sealed class InMemoryDashboardEventRepository : IDashboardEventRepository
    {
        private readonly List<DashboardEvent> _items = [];

        public IReadOnlyList<DashboardEvent> All => _items;

        public Task Add(DashboardEvent dashboardEvent, CancellationToken cancellationToken)
        {
            _items.Add(dashboardEvent);
            return Task.CompletedTask;
        }

        public Task<IReadOnlyList<DashboardEvent>> ListByAccountId(Guid accountId, CancellationToken cancellationToken)
            => Task.FromResult<IReadOnlyList<DashboardEvent>>(_items.Where(x => x.AccountId == accountId).ToList());
    }
}
