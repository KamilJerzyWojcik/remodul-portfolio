namespace Remodul.Orders.Application.UseCases.ForemanWorkflow;

internal static class ForemanMediaContentTypePolicy
{
    public static bool IsActiveContentType(string? contentType)
    {
        var normalized = Normalize(contentType);
        return normalized is "text/html" or "application/xhtml+xml" or "image/svg+xml";
    }

    public static string ResolveSafePreviewContentType(string? contentType)
        => IsActiveContentType(contentType)
            ? "application/octet-stream"
            : Normalize(contentType) is { Length: > 0 } normalized
                ? normalized
                : "application/octet-stream";

    public static string ResolveFileExtension(string? contentType, string? fallbackMime)
    {
        var value = !string.IsNullOrWhiteSpace(contentType) ? contentType : fallbackMime;
        var normalized = Normalize(value);

        if (normalized.Contains("jpeg") || normalized.Contains("jpg"))
            return ".jpg";
        if (normalized.Contains("png"))
            return ".png";
        if (normalized.Contains("pdf"))
            return ".pdf";

        return ".bin";
    }

    private static string Normalize(string? contentType)
    {
        if (string.IsNullOrWhiteSpace(contentType))
            return string.Empty;

        var mediaType = contentType.Split(';', 2)[0].Trim().ToLowerInvariant();
        return mediaType;
    }
}
