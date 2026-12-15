using Remodul.Directories.Application.Ports;
using Remodul.Collaboration.Application.Ports;

namespace Remodul.Collaboration.Infrastructure;

public sealed class EfCapacityQuery(IDirectoriesCapacityReadPort capacityReadPort) : ICapacityQuery
{
    private readonly IDirectoriesCapacityReadPort _capacityReadPort = capacityReadPort;

    public async Task<int> GetForemenCount(Guid contractorAccountId, CancellationToken cancellationToken)
        => await _capacityReadPort.GetForemenCount(contractorAccountId, cancellationToken);

    public async Task<int> GetBookedForemenCount(Guid contractorAccountId, DateOnly date, CancellationToken cancellationToken)
        => await _capacityReadPort.GetBookedForemenCount(contractorAccountId, date, cancellationToken);
}

