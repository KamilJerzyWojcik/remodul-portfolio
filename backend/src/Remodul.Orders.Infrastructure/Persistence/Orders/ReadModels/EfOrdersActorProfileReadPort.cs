using Microsoft.EntityFrameworkCore;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class EfOrdersActorProfileReadPort(DbContext dbContext) : IOrdersActorProfileReadPort
{
    private readonly DbContext _dbContext = dbContext;

    public async Task<OrdersActorProfileReadModel?> GetActiveByAccountId(Guid accountId, CancellationToken cancellationToken)
    {
        var profile = await _dbContext.Set<OrderV2ActorProfileEntity>()
            .AsNoTracking()
            .SingleOrDefaultAsync(x => x.AccountId == accountId && x.IsActive, cancellationToken);

        return profile is null
            ? null
            : new OrdersActorProfileReadModel(
                profile.AccountId,
                profile.OrdersRole,
                profile.TenantAccountId,
                BuildDisplayName(profile.FirstName, profile.LastName));
    }

    private static string? BuildDisplayName(string? firstName, string? lastName)
    {
        var normalized = string.Join(
            ' ',
            new[] { firstName, lastName }
                .Where(value => !string.IsNullOrWhiteSpace(value))
                .Select(value => value!.Trim()));

        return string.IsNullOrWhiteSpace(normalized) ? null : normalized;
    }
}
