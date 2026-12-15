using System.Text.Json;

namespace Remodul.Orders.Infrastructure.Persistence;

internal static class OrdersSealedWorkDocumentationPdfPayloads
{
    internal static SealedWorkDocumentationPdfRecord? Parse(string? payloadJson)
    {
        if (string.IsNullOrWhiteSpace(payloadJson))
            return null;

        try
        {
            using var document = JsonDocument.Parse(payloadJson);
            var root = document.RootElement;
            return new SealedWorkDocumentationPdfRecord(
                FileName: ReadString(root, "fileName") ?? "sealed-work-documentation.pdf",
                StoredPath: ReadString(root, "storedPath") ?? string.Empty,
                SealedAtUtc: ReadString(root, "sealedAtUtc") ?? DateTimeOffset.MinValue.ToString("O"),
                SealedByUserId: ReadGuid(root, "sealedByUserId"),
                SourceFingerprint: ReadString(root, "sourceFingerprint") ?? string.Empty);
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
}

internal sealed record SealedWorkDocumentationPdfRecord(
    string FileName,
    string StoredPath,
    string SealedAtUtc,
    Guid? SealedByUserId,
    string SourceFingerprint);
