using Remodul.Collaboration.Application.Contracts;

namespace Remodul.Collaboration.Application.Ports;

public interface IContractHistoryRepository
{
    Task AddMany(IReadOnlyList<ContractHistoryEntry> entries, CancellationToken cancellationToken);
    Task<IReadOnlyList<ContractHistoryEntry>> ListByContractId(Guid contractId, CancellationToken cancellationToken);
}

