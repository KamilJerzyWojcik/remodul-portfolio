using Remodul.Iam.Application.Ports;
using Remodul.Iam.Domain;

using Remodul.Orders.Application.Ports;

namespace Remodul.Iam.Application.Auth;

public sealed record ResolveAuthContextCommand(Guid AccountId, string? TenantRole, string? CompanyName, AccountKind AccountKind);

public sealed record ResolvedAuthContext(
    Guid AccountId,
    string? Role,
    string? TenantRole,
    AccountKind AccountKind,
    string? OrdersRole,
    Guid TenantAccountId,
    string? CompanyName,
    string? DisplayName);

public sealed class ResolveAuthContext(IOrdersActorProfileReadPort actorProfiles)
{
    private readonly IOrdersActorProfileReadPort _actorProfiles = actorProfiles;

    public async Task<ResolvedAuthContext> Handle(ResolveAuthContextCommand command, CancellationToken cancellationToken)
    {
        var ordersRole = GetDefaultOrdersRole(command.AccountKind, command.TenantRole);
        var tenantAccountId = command.AccountId;

        var profile = await _actorProfiles.GetActiveByAccountId(command.AccountId, cancellationToken);
        if (profile is not null)
        {
            ordersRole = profile.OrdersRole;
            tenantAccountId = profile.TenantAccountId;
        }

        return new ResolvedAuthContext(
            AccountId: command.AccountId,
            Role: command.TenantRole,
            TenantRole: command.TenantRole,
            AccountKind: command.AccountKind,
            OrdersRole: ordersRole,
            TenantAccountId: tenantAccountId,
            CompanyName: command.CompanyName,
            DisplayName: profile?.DisplayName);
    }

    private static string? GetDefaultOrdersRole(AccountKind accountKind, string? tenantRole)
    {
        if (accountKind is AccountKind.Admin)
            return null;

        if (accountKind is not AccountKind.TenantOwner)
            return null;

        return tenantRole switch
        {
            "Client" => "Klient",
            "Contractor" => "Wykonawca",
            _ => null,
        };
    }
}
