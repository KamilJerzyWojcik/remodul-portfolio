using Remodul.Collaboration.Application.Contracts;
using Remodul.Collaboration.Application.Ports;
using Remodul.Collaboration.Domain;

namespace Remodul.Collaboration.UnitTests;

public sealed class GetContractTests
{
    [Fact]
    public async Task Returns_success_for_participating_client()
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

        var useCase = new GetContract(partnerships, contracts);

        var result = await useCase.Handle(new GetContractCommand(clientId, PartyRole.Client, contractId), CancellationToken.None);

        var success = Assert.IsType<GetContractResult.Success>(result);
        Assert.Equal(contractId, success.Response.ContractId);
        Assert.Equal(partnershipId, success.Response.PartnershipId);
        Assert.Equal(ContractStatus.Active, success.Response.Status);
    }

    [Fact]
    public async Task Returns_invalid_request_for_empty_caller_account()
    {
        var useCase = new GetContract(new InMemoryPartnershipRepository(), new InMemoryContractRepository());

        var result = await useCase.Handle(new GetContractCommand(Guid.Empty, PartyRole.Client, Guid.NewGuid()), CancellationToken.None);

        Assert.IsType<GetContractResult.InvalidRequest>(result);
    }

    [Fact]
    public async Task Returns_invalid_request_for_none_role()
    {
        var useCase = new GetContract(new InMemoryPartnershipRepository(), new InMemoryContractRepository());

        var result = await useCase.Handle(new GetContractCommand(Guid.NewGuid(), PartyRole.None, Guid.NewGuid()), CancellationToken.None);

        Assert.IsType<GetContractResult.InvalidRequest>(result);
    }

    [Fact]
    public async Task Returns_contract_not_found_when_contract_does_not_exist()
    {
        var useCase = new GetContract(new InMemoryPartnershipRepository(), new InMemoryContractRepository());

        var result = await useCase.Handle(new GetContractCommand(Guid.NewGuid(), PartyRole.Client, Guid.NewGuid()), CancellationToken.None);

        Assert.IsType<GetContractResult.ContractNotFound>(result);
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

        var useCase = new GetContract(new InMemoryPartnershipRepository(), contracts);

        var result = await useCase.Handle(new GetContractCommand(Guid.NewGuid(), PartyRole.Client, contracts.All[0].Id), CancellationToken.None);

        Assert.IsType<GetContractResult.PartnershipNotFound>(result);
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

        var useCase = new GetContract(partnerships, contracts);

        var result = await useCase.Handle(new GetContractCommand(outsiderId, PartyRole.Client, contractId), CancellationToken.None);

        Assert.IsType<GetContractResult.NotAuthorized>(result);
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
}
