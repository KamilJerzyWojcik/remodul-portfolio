using System.Text.Json;

namespace Remodul.Orders.Infrastructure.Persistence;

internal static class OrdersWorkDocumentationApprovalPayloads
{
    internal static WorkDocumentationApprovalRecord? Parse(string? payloadJson)
    {
        if (string.IsNullOrWhiteSpace(payloadJson))
            return null;

        try
        {
            using var document = JsonDocument.Parse(payloadJson);
            var root = document.RootElement;
            return new WorkDocumentationApprovalRecord(
                ApprovedAtUtc: ReadString(root, "approvedAtUtc"),
                ApprovedByUserId: ReadGuid(root, "approvedByUserId"),
                ApprovedSourceFingerprint: ReadString(root, "approvedSourceFingerprint"));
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

internal sealed record WorkDocumentationApprovalRecord(
    string? ApprovedAtUtc,
    Guid? ApprovedByUserId,
    string? ApprovedSourceFingerprint);
