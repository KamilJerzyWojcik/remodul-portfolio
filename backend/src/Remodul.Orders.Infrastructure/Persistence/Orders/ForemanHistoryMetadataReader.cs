using System.Text.Json;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed record ForemanHistoryMetadata(
    string? MutationId,
    string? MediaId,
    string? RequestId,
    string? SyncRefId,
    string? ObjectId);

public static class ForemanHistoryMetadataReader
{
    public static ForemanHistoryMetadata FromPayload(string? payloadJson)
    {
        if (string.IsNullOrWhiteSpace(payloadJson))
            return new ForemanHistoryMetadata(null, null, null, null, null);

        try
        {
            using var document = JsonDocument.Parse(payloadJson);
            return new ForemanHistoryMetadata(
                Truncate(ReadString(document.RootElement, "mutationId")),
                Truncate(ReadString(document.RootElement, "mediaId")),
                Truncate(ReadString(document.RootElement, "requestId")),
                Truncate(ReadString(document.RootElement, "syncRefId")),
                Truncate(ReadString(document.RootElement, "objectId") ?? ReadString(document.RootElement, "duringObjectId")));
        }
        catch (JsonException)
        {
            return new ForemanHistoryMetadata(null, null, null, null, null);
        }
    }

    private static string? ReadString(JsonElement root, string propertyName)
        => root.TryGetProperty(propertyName, out var property) && property.ValueKind == JsonValueKind.String
            ? property.GetString()
            : null;

    private static string? Truncate(string? value)
    {
        if (string.IsNullOrWhiteSpace(value))
            return null;

        var normalized = value.Trim();
        return normalized.Length <= 100 ? normalized : normalized[..100];
    }
}
