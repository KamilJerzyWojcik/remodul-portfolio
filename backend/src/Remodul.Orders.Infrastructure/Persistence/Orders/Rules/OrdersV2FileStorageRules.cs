using System.Text.Json.Nodes;
using Remodul.Orders.Application.Workflow;
using Remodul.Orders.Domain.Workflow;

internal static class OrdersV2FileStorageRules
{
    internal static string ResolveWorkDocumentationStoredPath(JsonObject? settlementPayload)
    {
        var stored = OrdersV2PayloadRules.ReadPayloadString(settlementPayload, "workDocumentationStoredPath");
        if (!string.IsNullOrWhiteSpace(stored))
            return stored;
        return OrdersV2PayloadRules.ReadPayloadString(settlementPayload, "workDocumentationPdf");
    }

    internal static string ResolveWorkDocumentationFileName(JsonObject? settlementPayload, string storedPath)
    {
        var fileName = OrdersV2PayloadRules.ReadPayloadString(settlementPayload, "workDocumentationFileName");
        if (!string.IsNullOrWhiteSpace(fileName))
            return fileName;

        return ResolveOriginalPdfFileNameFromStoredPath(storedPath, "work-documentation.pdf");
    }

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
            var payloadFileName = OrdersV2PayloadRules.ReadPayloadString(technicalPayload, fileNameField);
            if (!string.IsNullOrWhiteSpace(payloadFileName))
                return payloadFileName;
        }

        var fileName = Path.GetFileName(storedPath);
        if (string.IsNullOrWhiteSpace(fileName))
            fileName = "technical.pdf";

        return RemoveTimestampFromStorageFileName(fileName);
    }

    internal static string BuildTimestampedPdfStorageFileName(string? originalFileName, string fallbackFileName)
    {
        var safeFileName = SanitizePdfFileName(originalFileName, fallbackFileName);
        var baseName = Path.GetFileNameWithoutExtension(safeFileName);
        var extension = Path.GetExtension(safeFileName);
        if (string.IsNullOrWhiteSpace(extension))
            extension = ".pdf";

        var timestamp = DateTimeOffset.UtcNow.ToString("yyyyMMddHHmmssfff");
        return $"{baseName}_{timestamp}{extension}";
    }

    internal static string BuildTimestampedStorageFileName(string? originalFileName, string fallbackFileName)
    {
        var safeFileName = SanitizeStorageFileName(originalFileName, fallbackFileName);
        var baseName = Path.GetFileNameWithoutExtension(safeFileName);
        var extension = Path.GetExtension(safeFileName);
        if (string.IsNullOrWhiteSpace(extension))
            extension = Path.GetExtension(fallbackFileName);
        if (string.IsNullOrWhiteSpace(extension))
            extension = ".bin";

        var timestamp = DateTimeOffset.UtcNow.ToString("yyyyMMddHHmmssfff");
        return $"{baseName}_{timestamp}{extension}";
    }

    internal static string RemoveTimestampFromStorageFileName(string fileName)
    {
        var extension = Path.GetExtension(fileName);
        var baseName = Path.GetFileNameWithoutExtension(fileName);
        if (string.IsNullOrWhiteSpace(baseName))
            return fileName;

        const int timestampLength = 17; // yyyyMMddHHmmssfff
        if (baseName.Length <= timestampLength + 1)
            return fileName;

        var separatorIndex = baseName.Length - (timestampLength + 1);
        if (baseName[separatorIndex] != '_')
            return fileName;

        var timestampSegment = baseName[(separatorIndex + 1)..];
        if (!timestampSegment.All(char.IsDigit))
            return fileName;

        var originalBaseName = baseName[..separatorIndex];
        if (string.IsNullOrWhiteSpace(originalBaseName))
            return fileName;

        return $"{originalBaseName}{extension}";
    }

    internal static bool IsPathWithinRoot(string path, string rootPath)
    {
        var fullPath = Path.GetFullPath(path);
        var fullRoot = Path.GetFullPath(rootPath)
            .TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar)
            + Path.DirectorySeparatorChar;

        var comparison = OperatingSystem.IsWindows()
            ? StringComparison.OrdinalIgnoreCase
            : StringComparison.Ordinal;

        return fullPath.StartsWith(fullRoot, comparison);
    }

    internal static string SanitizePdfDisplayFileName(string? originalFileName, string fallbackFileName)
    {
        var sanitized = SanitizeDisplayFileName(originalFileName, fallbackFileName);
        if (!sanitized.EndsWith(".pdf", StringComparison.OrdinalIgnoreCase))
            sanitized += ".pdf";

        return sanitized;
    }

    internal static string SanitizePdfFileName(string? originalFileName, string fallbackFileName)
    {
        var sanitized = SanitizeStorageFileName(originalFileName, fallbackFileName);
        if (!sanitized.EndsWith(".pdf", StringComparison.OrdinalIgnoreCase))
            sanitized += ".pdf";

        return sanitized;
    }

    internal static string SanitizeDisplayFileName(string? originalFileName, string fallbackFileName)
    {
        var fileName = Path.GetFileName(originalFileName ?? string.Empty);
        if (string.IsNullOrWhiteSpace(fileName))
            fileName = fallbackFileName;

        var invalidChars = Path.GetInvalidFileNameChars();
        var sanitizedChars = fileName
            .Select(ch => invalidChars.Contains(ch) || char.IsControl(ch) ? '_' : ch)
            .ToArray();
        var sanitized = new string(sanitizedChars).Trim();

        if (string.IsNullOrWhiteSpace(sanitized))
            sanitized = fallbackFileName;

        return sanitized;
    }

    internal static string SanitizeStorageFileName(string? originalFileName, string fallbackFileName)
    {
        var fileName = Path.GetFileName(originalFileName ?? string.Empty);
        if (string.IsNullOrWhiteSpace(fileName))
            fileName = fallbackFileName;

        var invalidChars = Path.GetInvalidFileNameChars();
        var sanitizedChars = fileName
            .Select(ch => invalidChars.Contains(ch) ? '_' : ch)
            .ToArray();
        var sanitized = new string(sanitizedChars).Trim();

        if (string.IsNullOrWhiteSpace(sanitized))
            sanitized = fallbackFileName;

        return sanitized;
    }

    internal static bool TryResolveTechnicalPdfField(string? technology, out string fieldName, out string fallbackFileName)
    {
        switch (technology?.Trim().ToLowerInvariant())
        {
            case "old":
                fieldName = "oldTechnologyPdf";
                fallbackFileName = "old-technology.pdf";
                return true;
            case "new":
                fieldName = "newTechnologyPdf";
                fallbackFileName = "new-technology.pdf";
                return true;
            default:
                fieldName = string.Empty;
                fallbackFileName = string.Empty;
                return false;
        }
    }

    internal static string ResolveForemanMediaStorageSubdirectory(string? context, string? objectId, string? shotKey)
    {
        if (!ForemanWorkflowVocabularyWireMapper.TryParseMediaContext(context, out var mediaContext))
            return "foreman-media";

        return mediaContext switch
        {
            ForemanMediaContext.Before => Path.Combine("foreman-media", "01-before"),
            ForemanMediaContext.During => Path.Combine(
                "foreman-media",
                "02-during",
                SanitizeStoragePathSegment(objectId, "unassigned-object"),
                SanitizeStoragePathSegment(shotKey, "unknown-shot")),
            ForemanMediaContext.After => Path.Combine("foreman-media", "03-after"),
            ForemanMediaContext.IssueTowar => Path.Combine("foreman-media", "90-issue-towar"),
            ForemanMediaContext.IssueScope => Path.Combine("foreman-media", "91-issue-scope"),
            _ => "foreman-media",
        };
    }

    internal static string ResolveWarehousemanReceiptStorageSubdirectory(Guid objectId, string slotKey)
        => Path.Combine(
            "warehouseman-receipts",
            SanitizeStoragePathSegment(objectId.ToString("D"), "unknown-object"),
            SanitizeStoragePathSegment(slotKey, "unknown-slot"));

    private static string ResolveOriginalPdfFileNameFromStoredPath(string storedPath, string fallbackFileName)
    {
        var fileName = Path.GetFileName(storedPath);
        if (string.IsNullOrWhiteSpace(fileName))
            return fallbackFileName;

        return RemoveTimestampFromStorageFileName(fileName);
    }

    private static string SanitizeStoragePathSegment(string? value, string fallbackValue)
    {
        var segment = value?.Trim();
        if (string.IsNullOrWhiteSpace(segment))
            segment = fallbackValue;

        var invalidChars = Path.GetInvalidFileNameChars();
        var sanitizedChars = segment
            .Select(ch => invalidChars.Contains(ch) || ch == Path.DirectorySeparatorChar || ch == Path.AltDirectorySeparatorChar ? '_' : ch)
            .ToArray();
        var sanitized = new string(sanitizedChars).Trim();

        return string.IsNullOrWhiteSpace(sanitized)
            ? fallbackValue
            : sanitized;
    }
}
