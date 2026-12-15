using Remodul.Collaboration.Application.Ports;

namespace Remodul.Collaboration.Application.Admin;

public sealed record PartnershipListItem(Guid PartnershipId, Guid ClientAccountId, Guid ContractorAccountId, bool IsArchived);

public sealed class ListPartnerships(IPartnershipRepository partnerships)
{
    private readonly IPartnershipRepository _partnerships = partnerships;

    public async Task<IReadOnlyList<PartnershipListItem>> Handle(CancellationToken cancellationToken)
    {
        var partnerships = await _partnerships.ListAll(cancellationToken);

        return partnerships
            .Select(x => new PartnershipListItem(x.Id, x.ClientAccountId, x.ContractorAccountId, x.IsArchived))
            .ToList();
    }
}

