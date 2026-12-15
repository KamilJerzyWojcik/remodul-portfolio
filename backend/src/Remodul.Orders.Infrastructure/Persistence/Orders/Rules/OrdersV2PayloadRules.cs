using System.Text.Json.Nodes;
using System.Globalization;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.SharedKernel.Validation;

internal static class OrdersV2PayloadRules
{
    internal sealed record TechnicalAdditionalAttachment(
        Guid AttachmentId,
        string FileName,
        string StoredPath,
        string ContentType,
        long SizeBytes,
        string UploadedAtUtc);

    internal static readonly string[] DefaultTechnicalDataRequiredFields =
    [
        "activityDescription",
        "keysLocation",
        "oldTechnologyPdf",
        "newTechnologyPdf",
        "workGuidelines",
        "copperInstallationScope",
        "crewWorkLimitations",
    ];

    internal static JsonObject? ParsePayload(string? payloadJson)
    {
        if (string.IsNullOrWhiteSpace(payloadJson))
            return null;

        try
        {
            return JsonNode.Parse(payloadJson) as JsonObject;
        }
        catch
        {
            return null;
        }
    }

    internal static string ReadPayloadString(JsonObject? payload, string key)
    {
        if (payload is null)
            return string.Empty;

        if (!payload.TryGetPropertyValue(key, out var node) || node is null)
            return string.Empty;

        return node.GetValue<string>() ?? string.Empty;
    }

    internal static string ResolveOrderLocation(string? orderLocation, JsonObject? orderCreatedPayload)
    {
        var normalizedOrderLocation = CommonInputValidation.Normalize(orderLocation);
        if (HasMeaningfulText(normalizedOrderLocation))
            return normalizedOrderLocation;

        return CommonInputValidation.Normalize(ReadPayloadString(orderCreatedPayload, "location"));
    }

    internal static Guid? ReadPayloadGuid(JsonObject? payload, string key)
    {
        var raw = ReadPayloadString(payload, key);
        return Guid.TryParse(raw, out var parsed) ? parsed : null;
    }

    internal static bool ReadPayloadBool(JsonObject? payload, string key)
    {
        if (payload is null)
            return false;

        if (!payload.TryGetPropertyValue(key, out var node) || node is null)
            return false;

        return node switch
        {
            JsonValue value when value.TryGetValue<bool>(out var parsedBool) => parsedBool,
            JsonValue value when value.TryGetValue<string>(out var parsedText) && bool.TryParse(parsedText, out var parsedFromText) => parsedFromText,
            _ => false,
        };
    }

    internal static List<Guid> ReadPayloadGuidList(JsonObject? payload, string key)
    {
        if (payload is null)
            return [];

        if (!payload.TryGetPropertyValue(key, out var node) || node is not JsonArray array)
            return [];

        var parsed = new List<Guid>();
        foreach (var item in array)
        {
            var raw = item?.GetValue<string>();
            if (Guid.TryParse(raw, out var value))
                parsed.Add(value);
        }

        return parsed;
    }

    internal static List<string> ReadPayloadStringList(JsonObject? payload, string key)
    {
        if (payload is null)
            return [];

        if (!payload.TryGetPropertyValue(key, out var node) || node is not JsonArray array)
            return [];

        var parsed = new List<string>();
        foreach (var item in array)
        {
            var raw = item?.GetValue<string>();
            if (!string.IsNullOrWhiteSpace(raw))
                parsed.Add(raw.Trim());
        }

        return parsed;
    }

    internal static List<OrderWarehouseRequestedObject> ReadWarehouseRequestedObjects(JsonObject? payload)
    {
        if (payload is null)
            return [];

        if (!payload.TryGetPropertyValue("warehouseRequestedObjects", out var node) || node is not JsonArray array)
            return [];

        var parsed = new List<OrderWarehouseRequestedObject>();
        foreach (var item in array)
        {
            if (item is not JsonObject itemObject)
                continue;

            var name = ReadObjectString(itemObject, "name") ?? ReadObjectString(itemObject, "Name") ?? string.Empty;
            var quantity = ReadObjectInt(itemObject, "quantity") ?? ReadObjectInt(itemObject, "Quantity")
                ?? OrdersWarehouseDeliveryObjectCatalog.DefaultQuantity;
            var transportToWarehouse = ReadObjectBool(itemObject, "transportToWarehouse")
                ?? ReadObjectBool(itemObject, "TransportToWarehouse")
                ?? true;
            if (!string.IsNullOrWhiteSpace(name) && quantity > 0)
                parsed.Add(new OrderWarehouseRequestedObject(name.Trim(), quantity, transportToWarehouse));
        }

        return parsed;
    }

    internal static List<TechnicalAdditionalAttachment> ReadTechnicalAdditionalAttachments(JsonObject? payload)
    {
        if (payload is null)
            return [];

        if (!payload.TryGetPropertyValue("additionalTechnicalAttachments", out var node) || node is not JsonArray array)
            return [];

        var parsed = new List<TechnicalAdditionalAttachment>();
        foreach (var item in array)
        {
            if (item is not JsonObject itemObject)
                continue;

            var attachmentIdRaw = ReadObjectString(itemObject, "attachmentId") ?? string.Empty;
            if (!Guid.TryParse(attachmentIdRaw, out var attachmentId))
                continue;

            var fileName = ReadObjectString(itemObject, "fileName") ?? string.Empty;
            var storedPath = ReadObjectString(itemObject, "storedPath") ?? string.Empty;
            var contentType = ReadObjectString(itemObject, "contentType") ?? string.Empty;
            var uploadedAtUtc = ReadObjectString(itemObject, "uploadedAtUtc")
                ?? ReadObjectString(itemObject, "uploadedAt")
                ?? string.Empty;
            var sizeBytes = ReadObjectLong(itemObject, "sizeBytes") ?? 0;

            if (!string.IsNullOrWhiteSpace(fileName) && !string.IsNullOrWhiteSpace(storedPath))
            {
                parsed.Add(new TechnicalAdditionalAttachment(
                    attachmentId,
                    fileName.Trim(),
                    storedPath.Trim(),
                    contentType.Trim(),
                    Math.Max(0, sizeBytes),
                    uploadedAtUtc.Trim()));
            }
        }

        return parsed;
    }

    internal static JsonArray BuildTechnicalAdditionalAttachmentsArray(IEnumerable<TechnicalAdditionalAttachment> attachments)
    {
        var array = new JsonArray();
        foreach (var attachment in attachments)
        {
            array.Add(new JsonObject
            {
                ["attachmentId"] = attachment.AttachmentId.ToString(),
                ["fileName"] = attachment.FileName,
                ["storedPath"] = attachment.StoredPath,
                ["contentType"] = attachment.ContentType,
                ["sizeBytes"] = attachment.SizeBytes,
                ["uploadedAtUtc"] = attachment.UploadedAtUtc,
            });
        }

        return array;
    }

    internal static bool HasCompleteTechnicalData(JsonObject? payload, IEnumerable<string>? requiredFields = null)
    {
        var fields = requiredFields?.ToArray() ?? DefaultTechnicalDataRequiredFields;
        if (payload is null || fields.Any(field => !HasMeaningfulText(ReadPayloadString(payload, field))))
            return false;

        if (!ReadPayloadBool(payload, "warehouseTransportRequired"))
            return true;

        return ReadPayloadGuid(payload, "warehousemanId").HasValue;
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

    internal static bool HasCompleteCoordinatorData(JsonObject? payload, bool hasDelegation)
    {
        if (payload is null)
            return false;

        var estimatedAmount = ReadPayloadString(payload, "estimatedAmount");
        if (string.IsNullOrWhiteSpace(estimatedAmount))
            return false;

        if (hasDelegation)
            return true;

        var foremanWorkerId = ReadPayloadGuid(payload, "foremanWorkerId");
        var workerIds = ReadPayloadGuidList(payload, "workerIds");
        return foremanWorkerId.HasValue && workerIds.Count > 0 && workerIds.Contains(foremanWorkerId.Value);
    }

    private static string? ReadObjectString(JsonObject payload, string key)
        => payload.TryGetPropertyValue(key, out var node) && node is not null
            ? node.ToString()
            : null;

    private static int? ReadObjectInt(JsonObject payload, string key)
    {
        if (!payload.TryGetPropertyValue(key, out var node) || node is null)
            return null;

        if (node is JsonValue value && value.TryGetValue<int>(out var number))
            return number;

        return int.TryParse(node.ToString(), NumberStyles.Integer, CultureInfo.InvariantCulture, out var parsed)
            ? parsed
            : null;
    }

    private static long? ReadObjectLong(JsonObject payload, string key)
    {
        if (!payload.TryGetPropertyValue(key, out var node) || node is null)
            return null;

        if (node is JsonValue value && value.TryGetValue<long>(out var number))
            return number;

        return long.TryParse(node.ToString(), NumberStyles.Integer, CultureInfo.InvariantCulture, out var parsed)
            ? parsed
            : null;
    }

    private static bool? ReadObjectBool(JsonObject payload, string key)
    {
        if (!payload.TryGetPropertyValue(key, out var node) || node is null)
            return null;

        if (node is JsonValue value && value.TryGetValue<bool>(out var flag))
            return flag;

        return bool.TryParse(node.ToString(), out var parsed) ? parsed : null;
    }
}
