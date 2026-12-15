using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Application.UseCases.Common;

public sealed record OrdersActorContext(Guid AccountId, OrdersRole Role, Guid TenantAccountId)
{
    public string RoleWire => OrdersRoleMapper.ToWire(Role);
}

public static class OrdersActorContextFactory
{
    public static bool TryCreate(Guid accountId, string roleWire, Guid tenantAccountId, out OrdersActorContext? context)
    {
        context = null;
        if (!OrdersRoleMapper.TryParse(roleWire, out var role))
            return false;

        context = new OrdersActorContext(accountId, role, tenantAccountId);
        return true;
    }
}

// Kept for backward-compatible handlers outside OrdersCore refactor scope.
public sealed record OrdersV2ActorContext(Guid AccountId, string OrdersRole, Guid TenantAccountId);
