namespace Remodul.Orders.Domain.Workflow;

public enum OrderStatus
{
    Draft = 1,
    DoUzupelnienia = 2,
    Gotowe72h = 3,
    Kara72h = 4,
    WRealizacji = 5,
    WystawianieFaktury = 6,
    FakturaWystawiona = 7,
    Zamkniete = 8,
    Odwolane = 9,
}

public static class OrderStatusMapper
{
    public static bool TryParse(string? value, out OrderStatus status)
    {
        status = value switch
        {
            "Draft" => OrderStatus.Draft,
            "DoUzupelnienia" => OrderStatus.DoUzupelnienia,
            "Gotowe72h" => OrderStatus.Gotowe72h,
            "Kara72h" => OrderStatus.Kara72h,
            "WRealizacji" => OrderStatus.WRealizacji,
            "WystawianieFaktury" => OrderStatus.WystawianieFaktury,
            "FakturaWystawiona" => OrderStatus.FakturaWystawiona,
            "Zamkniete" => OrderStatus.Zamkniete,
            "Odwolane" => OrderStatus.Odwolane,
            _ => default,
        };

        return value is "Draft"
            or "DoUzupelnienia"
            or "Gotowe72h"
            or "Kara72h"
            or "WRealizacji"
            or "WystawianieFaktury"
            or "FakturaWystawiona"
            or "Zamkniete"
            or "Odwolane";
    }

    public static string ToWire(OrderStatus status)
        => status switch
        {
            OrderStatus.Draft => "Draft",
            OrderStatus.DoUzupelnienia => "DoUzupelnienia",
            OrderStatus.Gotowe72h => "Gotowe72h",
            OrderStatus.Kara72h => "Kara72h",
            OrderStatus.WRealizacji => "WRealizacji",
            OrderStatus.WystawianieFaktury => "WystawianieFaktury",
            OrderStatus.FakturaWystawiona => "FakturaWystawiona",
            OrderStatus.Zamkniete => "Zamkniete",
            OrderStatus.Odwolane => "Odwolane",
            _ => string.Empty,
        };
}
