namespace Remodul.Orders.Domain.Workflow;

public enum OrderFormStage
{
    Inicjalizacja = 1,
    ZbieranieInformacji = 2,
    WRealizacji = 3,
    WystawianieFaktury = 4,
}

public static class OrderFormStageMapper
{
    public static bool TryParse(string? value, out OrderFormStage stage)
    {
        stage = value switch
        {
            "Inicjalizacja" => OrderFormStage.Inicjalizacja,
            "ZbieranieInformacji" => OrderFormStage.ZbieranieInformacji,
            "WRealizacji" => OrderFormStage.WRealizacji,
            "WystawianieFaktury" => OrderFormStage.WystawianieFaktury,
            _ => default,
        };

        return value is "Inicjalizacja" or "ZbieranieInformacji" or "WRealizacji" or "WystawianieFaktury";
    }

    public static string ToWire(OrderFormStage stage)
        => stage switch
        {
            OrderFormStage.Inicjalizacja => "Inicjalizacja",
            OrderFormStage.ZbieranieInformacji => "ZbieranieInformacji",
            OrderFormStage.WRealizacji => "WRealizacji",
            OrderFormStage.WystawianieFaktury => "WystawianieFaktury",
            _ => string.Empty,
        };
}
