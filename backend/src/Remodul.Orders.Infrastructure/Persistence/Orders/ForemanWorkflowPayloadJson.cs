using System.Text.Json;
using System.Text.Json.Nodes;
using Remodul.Orders.Application.Ports;

namespace Remodul.Orders.Infrastructure.Persistence;

internal static class ForemanWorkflowPayloadJson
{
    internal static string? ReadNestedJsonString(JsonObject payload, string objectName, string propertyName)
    {
        if (!payload.TryGetPropertyValue(objectName, out var node) || node is not JsonObject nested)
            return null;

        return ReadJsonString(nested, propertyName);
    }

    internal static string? ReadJsonString(JsonObject payload, string propertyName)
    {
        if (!payload.TryGetPropertyValue(propertyName, out var node) || node is null)
            return null;

        if (node is JsonValue value && value.TryGetValue<string>(out var text))
            return string.IsNullOrWhiteSpace(text) ? null : text.Trim();

        return null;
    }

    internal static string? TryReadPayloadString(string? payloadJson, string propertyName)
    {
        if (string.IsNullOrWhiteSpace(payloadJson))
            return null;

        try
        {
            using var document = JsonDocument.Parse(payloadJson);
            if (!document.RootElement.TryGetProperty(propertyName, out var property))
                return null;

            return property.ValueKind == JsonValueKind.String ? property.GetString() : null;
        }
        catch (JsonException)
        {
            return null;
        }
    }

    internal static DateTimeOffset? TryReadPayloadDateTimeOffset(string? payloadJson, string propertyName)
    {
        var raw = TryReadPayloadString(payloadJson, propertyName);
        return DateTimeOffset.TryParse(raw, out var parsed) ? parsed : null;
    }

    internal static Guid? TryReadPayloadGuid(string? payloadJson, string propertyName)
    {
        var raw = TryReadPayloadString(payloadJson, propertyName);
        return Guid.TryParse(raw, out var parsed) ? parsed : null;
    }

    internal static long? TryReadPayloadLong(string? payloadJson, string propertyName)
    {
        if (string.IsNullOrWhiteSpace(payloadJson))
            return null;

        try
        {
            using var document = JsonDocument.Parse(payloadJson);
            if (!document.RootElement.TryGetProperty(propertyName, out var property))
                return null;

            return property.ValueKind switch
            {
                JsonValueKind.Number when property.TryGetInt64(out var number) => number,
                JsonValueKind.String when long.TryParse(property.GetString(), out var parsed) => parsed,
                _ => null,
            };
        }
        catch (JsonException)
        {
            return null;
        }
    }

    internal static List<ForemanPhotoTagDto> TryReadPayloadPhotoTags(string? payloadJson)
    {
        if (string.IsNullOrWhiteSpace(payloadJson))
        {
            return [];
        }

        try
        {
            using var document = JsonDocument.Parse(payloadJson);
            if (!document.RootElement.TryGetProperty("additionalTags", out var tags) || tags.ValueKind != JsonValueKind.Array)
            {
                return [];
            }

            var parsed = new List<ForemanPhotoTagDto>();
            foreach (var tag in tags.EnumerateArray())
            {
                var kind = tag.TryGetProperty("Kind", out var pascalKind) && pascalKind.ValueKind == JsonValueKind.String
                    ? pascalKind.GetString()
                    : tag.TryGetProperty("kind", out var camelKind) && camelKind.ValueKind == JsonValueKind.String
                        ? camelKind.GetString()
                        : null;
                var value = tag.TryGetProperty("Value", out var pascalValue) && pascalValue.ValueKind == JsonValueKind.String
                    ? pascalValue.GetString()
                    : tag.TryGetProperty("value", out var camelValue) && camelValue.ValueKind == JsonValueKind.String
                        ? camelValue.GetString()
                        : null;
                if (string.IsNullOrWhiteSpace(kind) || string.IsNullOrWhiteSpace(value))
                {
                    continue;
                }

                parsed.Add(new ForemanPhotoTagDto(kind.Trim(), value.Trim()));
            }

            return parsed;
        }
        catch (JsonException)
        {
            return [];
        }
    }
}
