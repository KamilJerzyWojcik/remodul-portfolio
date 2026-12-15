namespace Remodul.Orders.Domain.Orders.Policies;

public static class OrdersWorkforcePolicy
{
    public static bool CanManageContractorPool(string ordersRole)
        => string.Equals(ordersRole, "Koordynator", StringComparison.Ordinal);

    public static bool CanManageOwnPool(string ordersRole)
        => string.Equals(ordersRole, "Podwykonawca", StringComparison.Ordinal);
}
