using Remodul.Directories.Application.Contractor;
using Remodul.Directories.Application.Ports;
using Remodul.Directories.Domain;

namespace Remodul.Directories.UnitTests;

public sealed class CreateForemanTests
{
    [Fact]
    public async Task Returns_success_and_saves_foreman_for_valid_request()
    {
        var repo = new InMemoryForemanRepository();
        var useCase = new CreateForeman(repo);
        var contractorId = Guid.NewGuid();

        var result = await useCase.Handle(new CreateForemanCommand(
            ContractorAccountId: contractorId,
            FirstName: "Jan",
            LastName: "Kowalski",
            Phone: "+48 600 100 200"), CancellationToken.None);

        var success = Assert.IsType<CreateForemanResult.Success>(result);
        Assert.NotEqual(Guid.Empty, success.Response.ForemanId);
        Assert.Contains(repo.Items, x => x.Id == success.Response.ForemanId && x.ContractorAccountId == contractorId);
    }

    [Fact]
    public async Task Returns_invalid_request_for_empty_contractor_id()
    {
        var useCase = new CreateForeman(new InMemoryForemanRepository());

        var result = await useCase.Handle(new CreateForemanCommand(
            ContractorAccountId: Guid.Empty,
            FirstName: "Jan",
            LastName: "Kowalski",
            Phone: "+48 600 100 200"), CancellationToken.None);

        Assert.IsType<CreateForemanResult.InvalidRequest>(result);
    }

    [Fact]
    public async Task Returns_invalid_request_for_domain_validation_errors()
    {
        var useCase = new CreateForeman(new InMemoryForemanRepository());

        var result = await useCase.Handle(new CreateForemanCommand(
            ContractorAccountId: Guid.NewGuid(),
            FirstName: "",
            LastName: "Kowalski",
            Phone: "+48 600 100 200"), CancellationToken.None);

        Assert.IsType<CreateForemanResult.InvalidRequest>(result);
    }

    private sealed class InMemoryForemanRepository : IForemanRepository
    {
        private readonly List<Foreman> _items = [];
        public IReadOnlyList<Foreman> Items => _items;

        public Task Add(Foreman foreman, CancellationToken cancellationToken)
        {
            _items.Add(foreman);
            return Task.CompletedTask;
        }

        public Task<IReadOnlyList<Foreman>> ListByContractorAccountId(Guid contractorAccountId, CancellationToken cancellationToken)
            => Task.FromResult<IReadOnlyList<Foreman>>(_items.Where(x => x.ContractorAccountId == contractorAccountId).ToList());
    }
}
