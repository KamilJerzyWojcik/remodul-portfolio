using System.Text.Json;

namespace Remodul.Orders.Infrastructure.Persistence;

internal static class OrdersGeneratedWorkDocumentationPdfPayloads
{
    internal static GeneratedWorkDocumentationPdfRecord? Parse(string? payloadJson)
    {
        if (string.IsNullOrWhiteSpace(payloadJson))
            return null;

        try
        {
            using var document = JsonDocument.Parse(payloadJson);
            var root = document.RootElement;
            return new GeneratedWorkDocumentationPdfRecord(
                FileName: ReadString(root, "fileName") ?? "generated-work-documentation.pdf",
                StoredPath: ReadString(root, "storedPath") ?? string.Empty,
                GeneratedAtUtc: ReadString(root, "generatedAtUtc") ?? DateTimeOffset.MinValue.ToString("O"),
                GeneratedByUserId: ReadGuid(root, "generatedByUserId"),
                SourceFingerprint: ReadString(root, "sourceFingerprint") ?? string.Empty,
                IsDraft: ReadBool(root, "isDraft"));
        }
        catch (JsonException)
        {
            return null;
        }
    }

    private static string? ReadString(JsonElement root, string propertyName)
        => root.TryGetProperty(propertyName, out var property) && property.ValueKind == JsonValueKind.String
            ? property.GetString()
            : null;

    private static Guid? ReadGuid(JsonElement root, string propertyName)
    {
        var value = ReadString(root, propertyName);
        return Guid.TryParse(value, out var guid) ? guid : null;
    }

    private static bool ReadBool(JsonElement root, string propertyName)
        => root.TryGetProperty(propertyName, out var property) && property.ValueKind is JsonValueKind.True or JsonValueKind.False
            ? property.GetBoolean()
            : false;
}

internal sealed record GeneratedWorkDocumentationPdfRecord(
    string FileName,
    string StoredPath,
    string GeneratedAtUtc,
    Guid? GeneratedByUserId,
    string SourceFingerprint,
    bool IsDraft);
