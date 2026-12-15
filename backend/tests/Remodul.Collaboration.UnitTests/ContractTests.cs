using Remodul.Collaboration.Application.Contracts;
using Remodul.Collaboration.Application.Dashboard;
using Remodul.Collaboration.Application.Ports;
using Remodul.Collaboration.Domain;

namespace Remodul.Collaboration.UnitTests;

public sealed class ContractTests
{
    [Fact]
    public async Task Create_contract_creates_draft_without_pending_acceptance_and_without_event()
    {
        var now = new DateTimeOffset(2026, 02, 11, 0, 0, 0, TimeSpan.Zero);
        var time = new FrozenTimeProvider(now);

        var partnerships = new InMemoryPartnershipRepository();
        var contracts = new InMemoryContractRepository();
        var history = new InMemoryHistoryRepository();
        var events = new InMemoryDashboardEventRepository();

        var partnershipId = Guid.NewGuid();
        var clientId = Guid.NewGuid();
        var contractorId = Guid.NewGuid();
        partnerships.Seed(new Partnership(partnershipId, clientId, contractorId, isArchived: false));

        var useCase = new CreateDemolitionContract(partnerships, contracts, history, time);

        var result = await useCase.Handle(
            new CreateDemolitionContractCommand(
                ClientAccountId: clientId,
                PartnershipId: partnershipId,
                TemplateDayOfWeek: 1,
                ArrivalFrom: new TimeOnly(7, 0),
                ArrivalTo: new TimeOnly(8, 0),
                LeadTimeDays: 7),
            CancellationToken.None);

        var success = Assert.IsType<CreateDemolitionContractResult.Success>(result);
        Assert.Equal(ContractStatus.Draft, success.Response.Status);
        Assert.Equal(PartyRole.None, success.Response.PendingAcceptanceByRole);

        var created = await contracts.GetById(success.Response.ContractId, CancellationToken.None);
        Assert.NotNull(created);
        Assert.Equal(ContractStatus.Draft, created.Status);
        Assert.Equal(PartyRole.None, created.PendingAcceptanceByRole);
        Assert.Equal(PartyRole.Client, created.DraftOwnerRole);
        Assert.Equal(1, created.DraftTemplateDayOfWeek);
        Assert.Equal(new TimeOnly(7, 0), created.DraftArrivalFrom);
        Assert.Equal(new TimeOnly(8, 0), created.DraftArrivalTo);
        Assert.Equal(7, created.DraftLeadTimeDays);

        var createdHistory = Assert.Single(history.All, x => x.ContractId == created.Id);
        Assert.Equal(ContractHistoryEntryType.ContractCreated, createdHistory.EntryType);
        Assert.Equal(PartyRole.Client, createdHistory.ActorRole);
        Assert.Equal(now, createdHistory.OccurredAt);

        Assert.DoesNotContain(events.All, x => x.AccountId == contractorId && x.EventType == DashboardEventType.ContractNeedsAcceptance);
    }

    [Fact]
    public async Task Create_contract_on_closed_contract_restarts_existing_contract_as_draft()
    {
        var now = new DateTimeOffset(2026, 02, 11, 0, 0, 0, TimeSpan.Zero);
        var time = new FrozenTimeProvider(now);

        var partnerships = new InMemoryPartnershipRepository();
        var contracts = new InMemoryContractRepository();
        var history = new InMemoryHistoryRepository();

        var partnershipId = Guid.NewGuid();
        var clientId = Guid.NewGuid();
        var contractorId = Guid.NewGuid();
        partnerships.Seed(new Partnership(partnershipId, clientId, contractorId, isArchived: false));

        var existing = new DemolitionContract(
            id: Guid.NewGuid(),
            partnershipId: partnershipId,
            status: ContractStatus.Closed,
            templateDayOfWeek: 3,
            arrivalFrom: new TimeOnly(9, 0),
            arrivalTo: new TimeOnly(10, 0),
            leadTimeDays: 10,
            cancellationFreeDays: DemolitionContract.DefaultCancellationFreeDays,
            deviationsRequireJustification: DemolitionContract.DefaultDeviationsRequireJustification,
            pendingAcceptanceByRole: PartyRole.None);
        contracts.Seed(existing);

        var useCase = new CreateDemolitionContract(partnerships, contracts, history, time);

        var result = await useCase.Handle(
            new CreateDemolitionContractCommand(
                ClientAccountId: clientId,
                PartnershipId: partnershipId,
                TemplateDayOfWeek: 1,
                ArrivalFrom: new TimeOnly(7, 0),
                ArrivalTo: new TimeOnly(8, 0),
                LeadTimeDays: 7),
            CancellationToken.None);

        var success = Assert.IsType<CreateDemolitionContractResult.Success>(result);
        Assert.Equal(existing.Id, success.Response.ContractId);
        Assert.Equal(ContractStatus.Draft, success.Response.Status);
        Assert.Equal(PartyRole.None, success.Response.PendingAcceptanceByRole);

        var restarted = await contracts.GetById(existing.Id, CancellationToken.None);
        Assert.NotNull(restarted);
        Assert.Equal(ContractStatus.Draft, restarted.Status);
        Assert.Equal(1, restarted.TemplateDayOfWeek);
        Assert.Equal(new TimeOnly(7, 0), restarted.ArrivalFrom);
        Assert.Equal(new TimeOnly(8, 0), restarted.ArrivalTo);
        Assert.Equal(7, restarted.LeadTimeDays);
        Assert.True(restarted.HasDraft);
        Assert.Equal(PartyRole.Client, restarted.DraftOwnerRole);
    }

    [Fact]
    public async Task Draft_owner_can_send_contract_to_waiting_and_emit_acceptance_event()
    {
        var now = new DateTimeOffset(2026, 02, 11, 0, 0, 0, TimeSpan.Zero);
        var time = new FrozenTimeProvider(now);

        var partnerships = new InMemoryPartnershipRepository();
        var contracts = new InMemoryContractRepository();
        var history = new InMemoryHistoryRepository();
        var events = new InMemoryDashboardEventRepository();

        var partnershipId = Guid.NewGuid();
        var clientId = Guid.NewGuid();
        var contractorId = Guid.NewGuid();
        partnerships.Seed(new Partnership(partnershipId, clientId, contractorId, isArchived: false));

        var contract = DemolitionContract.Create(
            id: Guid.NewGuid(),
            partnershipId: partnershipId,
            templateDayOfWeek: 1,
            arrivalFrom: new TimeOnly(7, 0),
            arrivalTo: new TimeOnly(8, 0),
            leadTimeDays: 7);
        contracts.Seed(contract);

        var send = new SendContractDraft(partnerships, contracts, history, events, time);
        var result = await send.Handle(new SendContractDraftCommand(clientId, PartyRole.Client, contract.Id), CancellationToken.None);

        Assert.IsType<SendContractDraftResult.Success>(result);

        var updated = await contracts.GetById(contract.Id, CancellationToken.None);
        Assert.NotNull(updated);
        Assert.Equal(ContractStatus.Waiting, updated.Status);
        Assert.Equal(PartyRole.Contractor, updated.PendingAcceptanceByRole);
        Assert.False(updated.HasDraft);

        var dashboardEvent = Assert.Single(events.All, x => x.AccountId == contractorId);
        Assert.Equal(DashboardEventType.ContractNeedsAcceptance, dashboardEvent.EventType);
        Assert.Equal(now, dashboardEvent.OccurredAt);
    }

    [Fact]
    public async Task Accept_contract_is_allowed_only_for_pending_acceptance_role()
    {
        var now = new DateTimeOffset(2026, 02, 11, 0, 0, 0, TimeSpan.Zero);
        var time = new FrozenTimeProvider(now);

        var partnerships = new InMemoryPartnershipRepository();
        var contracts = new InMemoryContractRepository();
        var history = new InMemoryHistoryRepository();
        var events = new InMemoryDashboardEventRepository();

        var partnershipId = Guid.NewGuid();
        var clientId = Guid.NewGuid();
        var contractorId = Guid.NewGuid();
        partnerships.Seed(new Partnership(partnershipId, clientId, contractorId, isArchived: false));

        var contract = DemolitionContract.Create(
            id: Guid.NewGuid(),
            partnershipId: partnershipId,
            templateDayOfWeek: 1,
            arrivalFrom: new TimeOnly(7, 0),
            arrivalTo: new TimeOnly(8, 0),
            leadTimeDays: 7);
        contracts.Seed(contract);

        var send = new SendContractDraft(partnerships, contracts, history, events, time);
        var sendResult = await send.Handle(new SendContractDraftCommand(clientId, PartyRole.Client, contract.Id), CancellationToken.None);
        Assert.IsType<SendContractDraftResult.Success>(sendResult);

        var accept = new AcceptContract(partnerships, contracts, history, events, time);

        var clientAttempt = await accept.Handle(new AcceptContractCommand(clientId, PartyRole.Client, contract.Id), CancellationToken.None);
        Assert.IsType<AcceptContractResult.AcceptNotAllowed>(clientAttempt);

        var contractorAttempt = await accept.Handle(new AcceptContractCommand(contractorId, PartyRole.Contractor, contract.Id), CancellationToken.None);
        Assert.IsType<AcceptContractResult.Success>(contractorAttempt);

        var updated = await contracts.GetById(contract.Id, CancellationToken.None);
        Assert.NotNull(updated);
        Assert.Equal(ContractStatus.Active, updated.Status);
        Assert.Equal(PartyRole.None, updated.PendingAcceptanceByRole);

        Assert.Contains(history.All, x => x.EntryType == ContractHistoryEntryType.ContractAccepted && x.ActorRole == PartyRole.Contractor);
        Assert.Contains(events.All, x => x.AccountId == clientId && x.EventType == DashboardEventType.ContractAccepted);
    }

    [Fact]
    public async Task Request_renegotiation_from_active_keeps_contract_active_and_saves_unsent_draft()
    {
        var now = new DateTimeOffset(2026, 02, 11, 0, 0, 0, TimeSpan.Zero);
        var time = new FrozenTimeProvider(now);

        var partnerships = new InMemoryPartnershipRepository();
        var contracts = new InMemoryContractRepository();

        var partnershipId = Guid.NewGuid();
        var clientId = Guid.NewGuid();
        var contractorId = Guid.NewGuid();
        partnerships.Seed(new Partnership(partnershipId, clientId, contractorId, isArchived: false));

        var contract = new DemolitionContract(
            id: Guid.NewGuid(),
            partnershipId: partnershipId,
            status: ContractStatus.Active,
            templateDayOfWeek: 1,
            arrivalFrom: new TimeOnly(7, 0),
            arrivalTo: new TimeOnly(8, 0),
            leadTimeDays: 7,
            cancellationFreeDays: DemolitionContract.DefaultCancellationFreeDays,
            deviationsRequireJustification: DemolitionContract.DefaultDeviationsRequireJustification,
            pendingAcceptanceByRole: PartyRole.None);
        contracts.Seed(contract);

        var renegotiate = new RequestContractRenegotiation(partnerships, contracts);
        var result = await renegotiate.Handle(new RequestContractRenegotiationCommand(
            CallerAccountId: contractorId,
            CallerRole: PartyRole.Contractor,
            ContractId: contract.Id,
            TemplateDayOfWeek: null,
            ArrivalFrom: null,
            ArrivalTo: null,
            LeadTimeDays: 10), CancellationToken.None);

        Assert.IsType<RequestContractRenegotiationResult.Success>(result);

        var updated = await contracts.GetById(contract.Id, CancellationToken.None);
        Assert.NotNull(updated);
        Assert.Equal(ContractStatus.Active, updated.Status);
        Assert.Equal(PartyRole.None, updated.PendingAcceptanceByRole);
        Assert.Equal(7, updated.LeadTimeDays);
        Assert.True(updated.HasDraft);
        Assert.Equal(PartyRole.Contractor, updated.DraftOwnerRole);
        Assert.Equal(10, updated.DraftLeadTimeDays);
    }

    [Fact]
    public async Task Request_renegotiation_from_waiting_enters_draft_workflow()
    {
        var now = new DateTimeOffset(2026, 02, 11, 0, 0, 0, TimeSpan.Zero);
        var time = new FrozenTimeProvider(now);

        var partnerships = new InMemoryPartnershipRepository();
        var contracts = new InMemoryContractRepository();
        var history = new InMemoryHistoryRepository();
        var events = new InMemoryDashboardEventRepository();

        var partnershipId = Guid.NewGuid();
        var clientId = Guid.NewGuid();
        var contractorId = Guid.NewGuid();
        partnerships.Seed(new Partnership(partnershipId, clientId, contractorId, isArchived: false));

        var contract = DemolitionContract.Create(
            id: Guid.NewGuid(),
            partnershipId: partnershipId,
            templateDayOfWeek: 1,
            arrivalFrom: new TimeOnly(7, 0),
            arrivalTo: new TimeOnly(8, 0),
            leadTimeDays: 7);
        contracts.Seed(contract);

        var send = new SendContractDraft(partnerships, contracts, history, events, time);
        var sendResult = await send.Handle(new SendContractDraftCommand(clientId, PartyRole.Client, contract.Id), CancellationToken.None);
        Assert.IsType<SendContractDraftResult.Success>(sendResult);

        var renegotiate = new RequestContractRenegotiation(partnerships, contracts);
        var result = await renegotiate.Handle(new RequestContractRenegotiationCommand(
            CallerAccountId: contractorId,
            CallerRole: PartyRole.Contractor,
            ContractId: contract.Id,
            TemplateDayOfWeek: 3,
            ArrivalFrom: new TimeOnly(9, 0),
            ArrivalTo: new TimeOnly(10, 30),
            LeadTimeDays: 10), CancellationToken.None);

        Assert.IsType<RequestContractRenegotiationResult.Success>(result);

        var updated = await contracts.GetById(contract.Id, CancellationToken.None);
        Assert.NotNull(updated);
        Assert.Equal(ContractStatus.Draft, updated.Status);
        Assert.Equal(PartyRole.None, updated.PendingAcceptanceByRole);
        Assert.Equal(PartyRole.Contractor, updated.DraftOwnerRole);
        Assert.Equal(3, updated.DraftTemplateDayOfWeek);
        Assert.Equal(new TimeOnly(9, 0), updated.DraftArrivalFrom);
        Assert.Equal(new TimeOnly(10, 30), updated.DraftArrivalTo);
        Assert.Equal(10, updated.DraftLeadTimeDays);
    }

    [Fact]
    public async Task Sending_active_unsent_draft_applies_terms_and_returns_waiting()
    {
        var now = new DateTimeOffset(2026, 02, 11, 0, 0, 0, TimeSpan.Zero);
        var time = new FrozenTimeProvider(now);

        var partnerships = new InMemoryPartnershipRepository();
        var contracts = new InMemoryContractRepository();
        var history = new InMemoryHistoryRepository();
        var events = new InMemoryDashboardEventRepository();

        var partnershipId = Guid.NewGuid();
        var clientId = Guid.NewGuid();
        var contractorId = Guid.NewGuid();
        partnerships.Seed(new Partnership(partnershipId, clientId, contractorId, isArchived: false));

        var contract = new DemolitionContract(
            id: Guid.NewGuid(),
            partnershipId: partnershipId,
            status: ContractStatus.Active,
            templateDayOfWeek: 1,
            arrivalFrom: new TimeOnly(7, 0),
            arrivalTo: new TimeOnly(8, 0),
            leadTimeDays: 7,
            cancellationFreeDays: DemolitionContract.DefaultCancellationFreeDays,
            deviationsRequireJustification: DemolitionContract.DefaultDeviationsRequireJustification,
            pendingAcceptanceByRole: PartyRole.None);
        contracts.Seed(contract);

        var renegotiate = new RequestContractRenegotiation(partnerships, contracts);
        var draftResult = await renegotiate.Handle(new RequestContractRenegotiationCommand(
            CallerAccountId: contractorId,
            CallerRole: PartyRole.Contractor,
            ContractId: contract.Id,
            TemplateDayOfWeek: 3,
            ArrivalFrom: new TimeOnly(9, 0),
            ArrivalTo: new TimeOnly(10, 30),
            LeadTimeDays: 10), CancellationToken.None);
        Assert.IsType<RequestContractRenegotiationResult.Success>(draftResult);

        var send = new SendContractDraft(partnerships, contracts, history, events, time);
        await history.AddMany([
            new ContractHistoryEntry(
                EntryId: Guid.NewGuid(),
                ContractId: contract.Id,
                OccurredAt: now.AddMinutes(-1),
                EntryType: ContractHistoryEntryType.ContractAccepted,
                ActorRole: PartyRole.Client,
                Field: null,
                OldValue: null,
                NewValue: null)
        ], CancellationToken.None);
        var sendResult = await send.Handle(new SendContractDraftCommand(contractorId, PartyRole.Contractor, contract.Id), CancellationToken.None);
        Assert.IsType<SendContractDraftResult.Success>(sendResult);

        var updated = await contracts.GetById(contract.Id, CancellationToken.None);
        Assert.NotNull(updated);
        Assert.Equal(ContractStatus.Waiting, updated.Status);
        Assert.Equal(PartyRole.Client, updated.PendingAcceptanceByRole);
        Assert.Equal(3, updated.TemplateDayOfWeek);
        Assert.Equal(new TimeOnly(9, 0), updated.ArrivalFrom);
        Assert.Equal(new TimeOnly(10, 30), updated.ArrivalTo);
        Assert.Equal(10, updated.LeadTimeDays);
        Assert.False(updated.HasDraft);

        var changes = history.All.Where(x => x.EntryType == ContractHistoryEntryType.FieldChanged).ToList();
        Assert.Equal(4, changes.Count);
        Assert.Contains(events.All, x => x.AccountId == clientId && x.EventType == DashboardEventType.ContractRenegotiationRequested);
    }

    [Fact]
    public async Task Closing_contract_clears_unsent_draft_terms()
    {
        var now = new DateTimeOffset(2026, 02, 11, 0, 0, 0, TimeSpan.Zero);
        var time = new FrozenTimeProvider(now);

        var partnerships = new InMemoryPartnershipRepository();
        var contracts = new InMemoryContractRepository();
        var history = new InMemoryHistoryRepository();

        var partnershipId = Guid.NewGuid();
        var clientId = Guid.NewGuid();
        var contractorId = Guid.NewGuid();
        partnerships.Seed(new Partnership(partnershipId, clientId, contractorId, isArchived: false));

        var contract = new DemolitionContract(
            id: Guid.NewGuid(),
            partnershipId: partnershipId,
            status: ContractStatus.Active,
            templateDayOfWeek: 1,
            arrivalFrom: new TimeOnly(7, 0),
            arrivalTo: new TimeOnly(8, 0),
            leadTimeDays: 7,
            cancellationFreeDays: DemolitionContract.DefaultCancellationFreeDays,
            deviationsRequireJustification: DemolitionContract.DefaultDeviationsRequireJustification,
            pendingAcceptanceByRole: PartyRole.None,
            draftOwnerRole: PartyRole.Contractor,
            draftTemplateDayOfWeek: 3,
            draftArrivalFrom: new TimeOnly(9, 0),
            draftArrivalTo: new TimeOnly(10, 30),
            draftLeadTimeDays: 10);
        contracts.Seed(contract);

        var close = new CloseContract(partnerships, contracts, history, time);
        var closeResult = await close.Handle(new CloseContractCommand(clientId, PartyRole.Client, contract.Id), CancellationToken.None);

        Assert.IsType<CloseContractResult.Success>(closeResult);

        var updated = await contracts.GetById(contract.Id, CancellationToken.None);
        Assert.NotNull(updated);
        Assert.Equal(ContractStatus.Closed, updated.Status);
        Assert.Equal(PartyRole.None, updated.PendingAcceptanceByRole);
        Assert.False(updated.HasDraft);
        Assert.Null(updated.DraftOwnerRole);
        Assert.Null(updated.DraftTemplateDayOfWeek);
        Assert.Null(updated.DraftArrivalFrom);
        Assert.Null(updated.DraftArrivalTo);
        Assert.Null(updated.DraftLeadTimeDays);
    }

    [Fact]
    public async Task Archived_partnership_blocks_write_operations()
    {
        var now = new DateTimeOffset(2026, 02, 11, 0, 0, 0, TimeSpan.Zero);
        var time = new FrozenTimeProvider(now);

        var partnerships = new InMemoryPartnershipRepository();
        var contracts = new InMemoryContractRepository();
        var history = new InMemoryHistoryRepository();

        var partnershipId = Guid.NewGuid();
        var clientId = Guid.NewGuid();
        var contractorId = Guid.NewGuid();
        partnerships.Seed(new Partnership(partnershipId, clientId, contractorId, isArchived: true));

        var create = new CreateDemolitionContract(partnerships, contracts, history, time);
        var createResult = await create.Handle(new CreateDemolitionContractCommand(
            ClientAccountId: clientId,
            PartnershipId: partnershipId,
            TemplateDayOfWeek: 1,
            ArrivalFrom: new TimeOnly(7, 0),
            ArrivalTo: new TimeOnly(8, 0),
            LeadTimeDays: 7), CancellationToken.None);

        Assert.IsType<CreateDemolitionContractResult.PartnershipArchived>(createResult);
    }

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
        {
            var index = _items.FindIndex(x => x.Id == partnership.Id);
            if (index < 0) throw new InvalidOperationException("Partnership not found.");
            _items[index] = partnership;
            return Task.CompletedTask;
        }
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
