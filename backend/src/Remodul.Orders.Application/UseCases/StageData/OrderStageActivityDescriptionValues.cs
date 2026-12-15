namespace Remodul.Orders.Application.UseCases.StageData;

internal static class OrderStageActivityDescriptionValues
{
    internal const string Liquidation = "Likwidacja";
    internal const string Remodeling = "Remodeling";

    internal static bool IsValid(string? value)
        => string.Equals(value, Liquidation, StringComparison.Ordinal)
           || string.Equals(value, Remodeling, StringComparison.Ordinal);
}
