using Remodul.Directories.Application.Contractor;
using Remodul.Directories.Application.Ports;
using Remodul.Directories.Domain;

namespace Remodul.Directories.UnitTests;

public sealed class DirectoriesTests
{
    [Fact]
    public void Foreman_requires_first_last_name_and_phone()
    {
        var id = Guid.NewGuid();
        var contractorId = Guid.NewGuid();

        Assert.Throws<ArgumentException>(() => new Foreman(
            id: id,
            contractorAccountId: contractorId,
            firstName: "",
            lastName: "Kowalski",
            phone: "+48 600 100 200"));

        Assert.Throws<ArgumentException>(() => new Foreman(
            id: id,
            contractorAccountId: contractorId,
            firstName: "Jan",
            lastName: "Kowalski",
            phone: ""));
    }

    [Fact]
    public async Task Availability_marks_foreman_as_unselectable_when_booked_for_day()
    {
        var contractorId = Guid.NewGuid();
        var date = new DateOnly(2026, 2, 23);

        var foremenRepo = new InMemoryForemanRepository();
        var bookingsRepo = new InMemoryForemanBookingRepository();

        var jan = new Foreman(Guid.NewGuid(), contractorId, "Jan", "Kowalski", "+48 600 100 200");
        var adam = new Foreman(Guid.NewGuid(), contractorId, "Adam", "Nowak", "+48 600 100 201");

        foremenRepo.Seed(jan);
        foremenRepo.Seed(adam);
        bookingsRepo.Seed(adam.Id, date);

        var useCase = new GetForemenAvailability(foremenRepo, bookingsRepo);
        var result = await useCase.Handle(contractorId, date, CancellationToken.None);

        var janAvailability = Assert.Single(result, x => x.ForemanId == jan.Id);
        var adamAvailability = Assert.Single(result, x => x.ForemanId == adam.Id);

        Assert.True(janAvailability.Selectable);
        Assert.False(adamAvailability.Selectable);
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

    private sealed class InMemoryForemanBookingRepository : IForemanBookingRepository
    {
        private readonly List<(Guid ForemanId, DateOnly Date)> _bookings = [];

        public void Seed(Guid foremanId, DateOnly date) => _bookings.Add((foremanId, date));

        public Task Add(Guid foremanId, DateOnly date, CancellationToken cancellationToken)
        {
            _bookings.Add((foremanId, date));
            return Task.CompletedTask;
        }

        public Task<IReadOnlySet<Guid>> ListBookedForemanIds(Guid contractorAccountId, DateOnly date, CancellationToken cancellationToken)
        {
            var booked = _bookings
                .Where(x => x.Date == date)
                .Select(x => x.ForemanId)
                .ToHashSet();

            return Task.FromResult<IReadOnlySet<Guid>>(booked);
        }
    }
}
