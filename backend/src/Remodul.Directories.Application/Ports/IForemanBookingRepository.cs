namespace Remodul.Directories.Application.Ports;

public interface IForemanBookingRepository
{
    Task Add(Guid foremanId, DateOnly date, CancellationToken cancellationToken);
    Task<IReadOnlySet<Guid>> ListBookedForemanIds(Guid contractorAccountId, DateOnly date, CancellationToken cancellationToken);
}

