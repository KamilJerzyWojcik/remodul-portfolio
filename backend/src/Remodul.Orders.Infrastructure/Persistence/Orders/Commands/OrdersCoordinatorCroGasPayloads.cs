using System.Text.Json;

namespace Remodul.Orders.Infrastructure.Persistence;

internal static class OrdersCoordinatorCroGasPayloads
{
    internal static CoordinatorCroGasRecord? Parse(string? payloadJson)
    {
        if (string.IsNullOrWhiteSpace(payloadJson))
            return null;

        try
        {
            using var document = JsonDocument.Parse(payloadJson);
            var root = document.RootElement;
            return new CoordinatorCroGasRecord(
                QuantityKg: ReadString(root, "quantityKg"),
                ConfirmedAtUtc: ReadString(root, "confirmedAtUtc"),
                ConfirmedByUserId: ReadGuid(root, "confirmedByUserId"),
                NameplatePhoto: ReadPhoto(root, "nameplatePhoto"),
                ScaleWithCylinderPhoto: ReadPhoto(root, "scaleWithCylinderPhoto"));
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

    private static CoordinatorCroGasPhotoRecord? ReadPhoto(JsonElement root, string propertyName)
    {
        if (!root.TryGetProperty(propertyName, out var property) || property.ValueKind != JsonValueKind.Object)
            return null;

        return new CoordinatorCroGasPhotoRecord(
            FileName: ReadString(property, "fileName"),
            StoredPath: ReadString(property, "storedPath"),
            ContentType: ReadString(property, "contentType"),
            CompletedAtUtc: ReadString(property, "completedAtUtc"));
    }
}

internal sealed record CoordinatorCroGasRecord(
    string? QuantityKg,
    string? ConfirmedAtUtc,
    Guid? ConfirmedByUserId,
    CoordinatorCroGasPhotoRecord? NameplatePhoto = null,
    CoordinatorCroGasPhotoRecord? ScaleWithCylinderPhoto = null);

internal sealed record CoordinatorCroGasPhotoRecord(
    string? FileName,
    string? StoredPath,
    string? ContentType,
    string? CompletedAtUtc);
