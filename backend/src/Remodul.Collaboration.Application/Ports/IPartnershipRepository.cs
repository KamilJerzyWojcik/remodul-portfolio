using Remodul.Collaboration.Domain;

namespace Remodul.Collaboration.Application.Ports;

public interface IPartnershipRepository
{
    Task<bool> AnyByPair(Guid clientAccountId, Guid contractorAccountId, CancellationToken cancellationToken);
    Task<Partnership?> GetById(Guid partnershipId, CancellationToken cancellationToken);
    Task<IReadOnlyList<Partnership>> ListAll(CancellationToken cancellationToken);
    Task Add(Partnership partnership, CancellationToken cancellationToken);
    Task Update(Partnership partnership, CancellationToken cancellationToken);
}

