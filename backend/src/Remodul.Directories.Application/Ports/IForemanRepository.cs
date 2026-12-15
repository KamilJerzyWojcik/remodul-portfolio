using Remodul.Directories.Domain;

namespace Remodul.Directories.Application.Ports;

public interface IForemanRepository
{
    Task Add(Foreman foreman, CancellationToken cancellationToken);
    Task<IReadOnlyList<Foreman>> ListByContractorAccountId(Guid contractorAccountId, CancellationToken cancellationToken);
}

