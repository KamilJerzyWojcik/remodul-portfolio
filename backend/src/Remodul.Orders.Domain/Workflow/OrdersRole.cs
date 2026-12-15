namespace Remodul.Orders.Domain.Workflow;

public enum OrdersRole
{
    Specjalista = 1,
    Klient = 2,
    Partner = 3,
    Magazynier = 4,
    Koordynator = 5,
    Wykonawca = 6,
    Podwykonawca = 7,
    Pracownik = 8,
}

public static class OrdersRoleMapper
{
    public static bool TryParse(string? value, out OrdersRole role)
    {
        role = value switch
        {
            "Specjalista" => OrdersRole.Specjalista,
            "Klient" => OrdersRole.Klient,
            "Partner" => OrdersRole.Partner,
            "Magazynier" => OrdersRole.Magazynier,
            "Koordynator" => OrdersRole.Koordynator,
            "Wykonawca" => OrdersRole.Wykonawca,
            "Podwykonawca" => OrdersRole.Podwykonawca,
            "Pracownik" => OrdersRole.Pracownik,
            _ => default,
        };

        return value is "Specjalista" or "Klient" or "Partner" or "Magazynier" or "Koordynator" or "Wykonawca" or "Podwykonawca" or "Pracownik";
    }

    public static string ToWire(OrdersRole role)
        => role switch
        {
            OrdersRole.Specjalista => "Specjalista",
            OrdersRole.Klient => "Klient",
            OrdersRole.Partner => "Partner",
            OrdersRole.Magazynier => "Magazynier",
            OrdersRole.Koordynator => "Koordynator",
            OrdersRole.Wykonawca => "Wykonawca",
            OrdersRole.Podwykonawca => "Podwykonawca",
            OrdersRole.Pracownik => "Pracownik",
            _ => string.Empty,
        };
}
