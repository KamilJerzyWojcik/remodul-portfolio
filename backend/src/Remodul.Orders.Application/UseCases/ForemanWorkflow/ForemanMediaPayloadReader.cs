using System.Text.Json;
using Remodul.Orders.Application.Ports;

namespace Remodul.Orders.Application.UseCases.ForemanWorkflow;

internal static class ForemanMediaPayloadReader
{
    public static string? ReadString(string? payloadJson, string propertyName)
    {
        if (string.IsNullOrWhiteSpace(payloadJson))
            return null;

        try
        {
            using var document = JsonDocument.Parse(payloadJson);
            if (!document.RootElement.TryGetProperty(propertyName, out var property))
                return null;

            return property.ValueKind == JsonValueKind.String
                ? property.GetString()
                : null;
        }
        catch (JsonException)
        {
            return null;
        }
    }

    public static long? ReadLong(string? payloadJson, string propertyName)
    {
        if (string.IsNullOrWhiteSpace(payloadJson))
            return null;

        try
        {
            using var document = JsonDocument.Parse(payloadJson);
            if (!document.RootElement.TryGetProperty(propertyName, out var property))
                return null;

            if (property.ValueKind == JsonValueKind.Number && property.TryGetInt64(out var value))
                return value;

            return property.ValueKind == JsonValueKind.String && long.TryParse(property.GetString(), out value)
                ? value
                : null;
        }
        catch (JsonException)
        {
            return null;
        }
    }

    public static IReadOnlyList<ForemanPhotoTagDto> ReadPhotoTags(string? payloadJson)
    {
        if (string.IsNullOrWhiteSpace(payloadJson))
            return [];

        try
        {
            using var document = JsonDocument.Parse(payloadJson);
            if (!document.RootElement.TryGetProperty("additionalTags", out var tags) || tags.ValueKind != JsonValueKind.Array)
                return [];

            return tags
                .EnumerateArray()
                .Select(tag => new ForemanPhotoTagDto(
                    ReadString(tag, "kind") ?? string.Empty,
                    ReadString(tag, "value") ?? string.Empty))
                .Where(tag => !string.IsNullOrWhiteSpace(tag.Kind) && !string.IsNullOrWhiteSpace(tag.Value))
                .ToList();
        }
        catch (JsonException)
        {
            return [];
        }
    }

    private static string? ReadString(JsonElement element, string propertyName)
    {
        if (!element.TryGetProperty(propertyName, out var property))
            return null;

        return property.ValueKind == JsonValueKind.String
            ? property.GetString()
            : null;
    }
}
