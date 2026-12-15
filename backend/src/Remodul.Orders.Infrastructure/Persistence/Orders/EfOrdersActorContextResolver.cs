using Microsoft.EntityFrameworkCore;
using Remodul.Iam.Application.Ports;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class EfOrdersActorContextResolver(
    DbContext db,
    IIamAccountContextReadPort iamAccountContextReadPort) : IOrdersCoreAuthorizationService
{
    private readonly DbContext _db = db;
    private readonly IIamAccountContextReadPort _iamAccountContextReadPort = iamAccountContextReadPort;

    public async Task<OrdersActorContext?> ResolveActor(Guid accountId, CancellationToken ct)
    {
        if (accountId == Guid.Empty)
            return null;

        var profile = await _db.Set<OrderV2ActorProfileEntity>()
            .AsNoTracking()
            .SingleOrDefaultAsync(x => x.AccountId == accountId && x.IsActive, ct);
        if (profile is not null)
        {
            return OrdersActorContextFactory.TryCreate(profile.AccountId, profile.OrdersRole, profile.TenantAccountId, out var actor)
                ? actor
                : null;
        }

        var account = await _iamAccountContextReadPort.GetById(accountId, ct);
        if (account is null || !account.IsActive)
            return null;

        var fallbackRole = OrdersRoleMappingRules.GetDefaultOrdersV2Role(account.AccountKind, account.Role);
        if (string.IsNullOrWhiteSpace(fallbackRole))
            return null;

        return OrdersActorContextFactory.TryCreate(accountId, fallbackRole, account.AccountId, out var fallbackActor)
            ? fallbackActor
            : null;
    }
}
