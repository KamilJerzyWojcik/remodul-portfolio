using System.Globalization;
using System.Text.Json.Nodes;
using Remodul.Orders.Application.UseCases.OrdersCore;

namespace Remodul.Orders.Application.UseCases.StageData;

internal static class OrderStageDataPayloadRules
{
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
        if (payload is null || !payload.TryGetPropertyValue(key, out var node) || node is null)
            return string.Empty;

        return node.GetValue<string>() ?? string.Empty;
    }

    internal static Guid? ReadPayloadGuid(JsonObject? payload, string key)
    {
        var raw = ReadPayloadString(payload, key);
        return Guid.TryParse(raw, out var parsed) ? parsed : null;
    }

    internal static bool ReadPayloadBool(JsonObject? payload, string key)
    {
        if (payload is null || !payload.TryGetPropertyValue(key, out var node) || node is null)
            return false;

        return node switch
        {
            JsonValue value when value.TryGetValue<bool>(out var parsedBool) => parsedBool,
            JsonValue value when value.TryGetValue<string>(out var parsedText) && bool.TryParse(parsedText, out var parsedFromText) => parsedFromText,
            _ => false,
        };
    }

    internal static string GetString(JsonObject payload, string field)
        => GetOptionalString(payload, field) ?? string.Empty;

    internal static string? GetOptionalString(JsonObject payload, string field)
    {
        var value = payload[field]?.ToString();
        return string.IsNullOrWhiteSpace(value) ? value : Normalize(value);
    }

    internal static List<string> GetStringArray(JsonObject payload, string field)
        => (payload[field] as JsonArray)
            ?.Select(node => node?.ToString())
            .Where(value => !string.IsNullOrWhiteSpace(value))
            .Select(value => value!)
            .ToList()
            ?? [];

    internal static List<OrderWarehouseRequestedObjectInput> GetWarehouseRequestedObjectInputs(JsonObject payload, string field)
    {
        if (payload[field] is not JsonArray array)
            return [];

        var parsed = new List<OrderWarehouseRequestedObjectInput>();
        foreach (var node in array)
        {
            if (node is not JsonObject item)
                continue;

            var name = ReadObjectString(item, "name") ?? ReadObjectString(item, "Name") ?? string.Empty;
            parsed.Add(new OrderWarehouseRequestedObjectInput(
                name,
                ReadObjectInt(item, "quantity") ?? ReadObjectInt(item, "Quantity"),
                ReadObjectBool(item, "transportToWarehouse") ?? ReadObjectBool(item, "TransportToWarehouse")));
        }

        return parsed;
    }

    internal static JsonObject BuildSettlementSummaryPayload(
        JsonObject? existingPayload,
        string? demolitionAmount = null,
        string? workDocumentationPdf = null,
        string? invoiceIssued = null,
        string? foreman = null,
        string? workers = null,
        string? foremanWorkerId = null,
        IEnumerable<Guid>? workerIds = null,
        string? subcontractorId = null)
        => new()
        {
            ["demolitionAmount"] = demolitionAmount ?? ReadPayloadString(existingPayload, "demolitionAmount"),
            ["workDocumentationPdf"] = workDocumentationPdf ?? ReadPayloadString(existingPayload, "workDocumentationPdf"),
            ["workDocumentationFileName"] = ReadPayloadString(existingPayload, "workDocumentationFileName"),
            ["workDocumentationStoredPath"] = ReadPayloadString(existingPayload, "workDocumentationStoredPath"),
            ["workDocumentationUploadedAt"] = ReadPayloadString(existingPayload, "workDocumentationUploadedAt"),
            ["invoiceIssued"] = invoiceIssued ?? ReadPayloadString(existingPayload, "invoiceIssued"),
            ["foreman"] = foreman ?? ReadPayloadString(existingPayload, "foreman"),
            ["workers"] = workers ?? ReadPayloadString(existingPayload, "workers"),
            ["foremanWorkerId"] = foremanWorkerId ?? ReadPayloadString(existingPayload, "foremanWorkerId"),
            ["workerIds"] = ResolveWorkerIdsNode(existingPayload, workerIds),
            ["subcontractorId"] = subcontractorId ?? ReadPayloadString(existingPayload, "subcontractorId"),
        };

    internal static string ResolveTechnicalPdfFileName(JsonObject? technicalPayload, string fieldName, string storedPath)
    {
        var fileNameField = fieldName switch
        {
            "oldTechnologyPdf" => "oldTechnologyPdfFileName",
            "newTechnologyPdf" => "newTechnologyPdfFileName",
            _ => string.Empty,
        };

        if (!string.IsNullOrWhiteSpace(fileNameField))
        {
            var payloadFileName = ReadPayloadString(technicalPayload, fileNameField);
            if (!string.IsNullOrWhiteSpace(payloadFileName))
                return payloadFileName;
        }

        var fileName = Path.GetFileName(storedPath);
        if (string.IsNullOrWhiteSpace(fileName))
            fileName = "technical.pdf";

        return RemoveTimestampFromStorageFileName(fileName);
    }

    internal static bool HasMeaningfulText(string? value)
        => OrderStageTechnicalDataCompletenessPolicy.HasMeaningfulText(value);

    private static JsonArray? ResolveWorkerIdsNode(JsonObject? existingPayload, IEnumerable<Guid>? workerIds)
    {
        if (workerIds is not null)
        {
            var array = new JsonArray();
            foreach (var workerId in workerIds)
                array.Add(workerId.ToString());

            return array;
        }

        return existingPayload?["workerIds"]?.DeepClone() as JsonArray;
    }


    private static string Normalize(string value)
        => string.Join(
            " ",
            value
                .Trim()
                .Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries));

    private static string RemoveTimestampFromStorageFileName(string fileName)
    {
        var extension = Path.GetExtension(fileName);
        var baseName = Path.GetFileNameWithoutExtension(fileName);
        if (string.IsNullOrWhiteSpace(baseName))
            return fileName;

        const int timestampLength = 17;
        if (baseName.Length <= timestampLength + 1)
            return fileName;

        var separatorIndex = baseName.Length - (timestampLength + 1);
        if (baseName[separatorIndex] != '_')
            return fileName;

        var timestampSegment = baseName[(separatorIndex + 1)..];
        if (!timestampSegment.All(char.IsDigit))
            return fileName;

        var originalBaseName = baseName[..separatorIndex];
        return string.IsNullOrWhiteSpace(originalBaseName)
            ? fileName
            : $"{originalBaseName}{extension}";
    }

    internal static bool TryParseInvariantAmount(string value)
        => decimal.TryParse(
            value,
            NumberStyles.AllowLeadingSign | NumberStyles.AllowDecimalPoint,
            CultureInfo.InvariantCulture,
            out _);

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

    private static bool? ReadObjectBool(JsonObject payload, string key)
    {
        if (!payload.TryGetPropertyValue(key, out var node) || node is null)
            return null;

        if (node is JsonValue value && value.TryGetValue<bool>(out var flag))
            return flag;

        return bool.TryParse(node.ToString(), out var parsed) ? parsed : null;
    }
}
