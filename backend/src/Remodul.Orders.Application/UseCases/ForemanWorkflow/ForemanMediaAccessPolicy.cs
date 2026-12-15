using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Application.UseCases.ForemanWorkflow;

internal static class ForemanMediaAccessPolicy
{
    public static async Task<OrdersUseCaseResult?> EnsureMobileForemanAccess(
        IOrderForemanCommandStore commandStore,
        ForemanOrderCommandScope order,
        OrdersActorContext actor,
        string action,
        CancellationToken ct)
    {
        if (!IsMobileForemanRole(actor.Role))
            return ForemanMediaUseCaseResults.PermissionDenied(actor, "orders", action);

        if (order.ContractorAccountId != actor.TenantAccountId)
            return ForemanMediaUseCaseResults.TenantScopeViolation(actor, "orders", action);

        if (!await commandStore.IsOrderInActorScope(actor, order.OrderId, ct))
            return ForemanMediaUseCaseResults.NotFound("ORDER_ASSIGNMENT_NOT_FOUND");

        return null;
    }

    private static bool IsMobileForemanRole(OrdersRole role)
        => role is OrdersRole.Podwykonawca or OrdersRole.Pracownik;
}
