namespace Remodul.Orders.Domain.Orders.Policies;

public static class OrderDocumentsPolicy
{
    private static readonly HashSet<string> PdfContentTypes =
    [
        "application/pdf",
        "application/x-pdf",
        "application/octet-stream",
    ];

    public static bool IsPdfFile(string fileName, string? contentType)
    {
        if (!fileName.EndsWith(".pdf", StringComparison.OrdinalIgnoreCase))
            return false;

        var normalizedContentType = (contentType ?? string.Empty).Trim().ToLowerInvariant();
        return PdfContentTypes.Contains(normalizedContentType);
    }
}
