using Microsoft.EntityFrameworkCore;
using Remodul.Iam.Application.Ports;

namespace Remodul.Iam.Infrastructure;

public sealed class EfIamAccountReadPort(DbContext dbContext) : IIamAccountReadPort
{
    private readonly DbContext _dbContext = dbContext;

    public async Task<IReadOnlyDictionary<Guid, string>> GetCompanyNamesByIds(
        IReadOnlyCollection<Guid> accountIds,
        CancellationToken cancellationToken)
    {
        if (accountIds.Count == 0)
            return new Dictionary<Guid, string>();

        var ids = accountIds.Distinct().ToArray();
        var rows = await _dbContext.Set<AccountEntity>()
            .AsNoTracking()
            .Where(x => ids.Contains(x.Id))
            .Select(x => new { x.Id, x.CompanyName })
            .ToListAsync(cancellationToken);

        return rows.ToDictionary(x => x.Id, x => x.CompanyName);
    }
}
