using System.Globalization;

namespace Remodul.Orders.Application.UseCases.StageData;

public sealed record OrderStageTechnicalDataSnapshot(
    string ActivityDescription,
    string KeysLocation,
    string OldTechnologyPdf,
    string NewTechnologyPdf,
    string WorkGuidelines,
    string CopperInstallationScope,
    string CrewWorkLimitations,
    bool WarehouseTransportRequired,
    Guid? WarehousemanId);

public static class OrderStageTechnicalDataCompletenessPolicy
{
    public static bool IsComplete(OrderStageTechnicalDataSnapshot snapshot)
    {
        var hasRequiredCore =
            HasMeaningfulText(snapshot.ActivityDescription)
            && OrderStageActivityDescriptionValues.IsValid(snapshot.ActivityDescription)
            && HasMeaningfulText(snapshot.KeysLocation)
            && HasMeaningfulText(snapshot.OldTechnologyPdf)
            && HasMeaningfulText(snapshot.NewTechnologyPdf)
            && HasMeaningfulText(snapshot.WorkGuidelines)
            && HasMeaningfulText(snapshot.CopperInstallationScope)
            && HasMeaningfulText(snapshot.CrewWorkLimitations);

        if (!hasRequiredCore)
            return false;

        return !snapshot.WarehouseTransportRequired || snapshot.WarehousemanId.HasValue;
    }

    internal static bool HasMeaningfulText(string? value)
    {
        if (string.IsNullOrWhiteSpace(value))
            return false;

        Span<char> buffer = stackalloc char[value.Length];
        var index = 0;
        foreach (var character in value)
        {
            if (!char.IsWhiteSpace(character) && CharUnicodeInfo.GetUnicodeCategory(character) != UnicodeCategory.Format)
                buffer[index++] = character;
        }

        return index > 0;
    }
}
