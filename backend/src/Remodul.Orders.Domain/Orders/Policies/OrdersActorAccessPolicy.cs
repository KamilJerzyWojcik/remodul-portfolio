namespace Remodul.Orders.Domain.Orders.Policies;

public static class OrdersActorAccessPolicy
{
    public static bool CanManagePartners(string ordersRole)
        => string.Equals(ordersRole, "Specjalista", StringComparison.Ordinal);

    public static bool CanManageWarehousemen(string ordersRole)
        => string.Equals(ordersRole, "Specjalista", StringComparison.Ordinal);

    public static bool CanManageSpecialists(string ordersRole)
        => string.Equals(ordersRole, "Klient", StringComparison.Ordinal);

    public static bool CanManageCoordinators(string ordersRole)
        => string.Equals(ordersRole, "Wykonawca", StringComparison.Ordinal);

    public static bool CanManageSubcontractors(string ordersRole)
        => string.Equals(ordersRole, "Koordynator", StringComparison.Ordinal);
}
