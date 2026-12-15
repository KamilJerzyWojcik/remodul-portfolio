namespace Remodul.Directories.Application.Ports;

public interface IDirectoriesCapacityReadPort
{
    Task<int> GetForemenCount(Guid contractorAccountId, CancellationToken cancellationToken);
    Task<int> GetBookedForemenCount(Guid contractorAccountId, DateOnly date, CancellationToken cancellationToken);
}
