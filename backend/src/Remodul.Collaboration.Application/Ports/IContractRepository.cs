using Remodul.Collaboration.Domain;

namespace Remodul.Collaboration.Application.Ports;

public interface IContractRepository
{
    Task<DemolitionContract?> GetById(Guid contractId, CancellationToken cancellationToken);
    Task<DemolitionContract?> GetByPartnershipId(Guid partnershipId, CancellationToken cancellationToken);
    Task Add(DemolitionContract contract, CancellationToken cancellationToken);
    Task Update(DemolitionContract contract, CancellationToken cancellationToken);
}

