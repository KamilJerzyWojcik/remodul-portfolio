using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Domain.Orders.Policies;

public static class OrderExceptionPolicy
{
    public static OrderDomainValidationResult ValidateDecision(
        OrderAggregate order,
        OrdersRole actorRole,
        bool tenantInScope,
        bool alreadyDecided)
    {
        if (actorRole != OrdersRole.Koordynator)
        {
            return OrderDomainValidationResult.Failure(
                OrderDomainValidationError.Forbidden("orders.exception", "decision", OrdersRoleMapper.ToWire(actorRole)));
        }

        if (!tenantInScope)
        {
            return OrderDomainValidationResult.Failure(
                new OrderDomainValidationError(
                    "TENANT_SCOPE_VIOLATION",
                    [
                        new OrderDomainFieldError("resource", "orders.exception"),
                        new OrderDomainFieldError("action", "decision"),
                        new OrderDomainFieldError("role", OrdersRoleMapper.ToWire(actorRole)),
                    ]));
        }

        if (!order.ExceptionMode || alreadyDecided)
            return OrderDomainValidationResult.Failure(OrderDomainValidationError.Conflict("VALIDATION_TRANSITION_NOT_ALLOWED"));

        return OrderDomainValidationResult.Success();
    }
}
