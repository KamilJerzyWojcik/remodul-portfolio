using Remodul.Directories.Application.Ports;

namespace Remodul.Directories.Application.Contractor;

public sealed record ForemanListItem(Guid ForemanId, string FirstName, string LastName, string Phone);

public sealed class ListForemen(IForemanRepository foremen)
{
    private readonly IForemanRepository _foremen = foremen;

    public async Task<IReadOnlyList<ForemanListItem>> Handle(Guid contractorAccountId, CancellationToken cancellationToken)
    {
        if (contractorAccountId == Guid.Empty) return [];

        var items = await _foremen.ListByContractorAccountId(contractorAccountId, cancellationToken);

        return items
            .Select(x => new ForemanListItem(x.Id, x.FirstName, x.LastName, x.Phone))
            .ToList();
    }
}

