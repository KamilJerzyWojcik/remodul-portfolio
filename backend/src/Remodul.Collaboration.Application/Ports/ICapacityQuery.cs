namespace Remodul.Collaboration.Application.Ports;

public interface ICapacityQuery
{
    Task<int> GetForemenCount(Guid contractorAccountId, CancellationToken cancellationToken);
    Task<int> GetBookedForemenCount(Guid contractorAccountId, DateOnly date, CancellationToken cancellationToken);
}

