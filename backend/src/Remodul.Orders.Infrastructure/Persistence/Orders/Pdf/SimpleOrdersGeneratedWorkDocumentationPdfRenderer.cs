using System.Text;

namespace Remodul.Orders.Infrastructure.Persistence;

internal sealed class SimpleOrdersGeneratedWorkDocumentationPdfRenderer : IOrdersGeneratedWorkDocumentationPdfRenderer
{
    public Task<byte[]> Render(GeneratedWorkDocumentationPdfRenderRequest request, CancellationToken ct)
    {
        ct.ThrowIfCancellationRequested();

        var lines = new[]
        {
            NormalizeText(request.DocumentTitle),
            $"Zamowienie: {NormalizeText(request.OrderNumber)}",
            $"Wykonawca: {NormalizeText(request.ContractorCompanyName)}",
            $"Status: {(request.IsDraft ? "Wersja robocza" : "Aktualna wersja")}",
            $"Fingerprint: {NormalizeText(request.SourceFingerprint)}",
            $"Wygenerowano: {request.GeneratedAtUtc:yyyy-MM-dd HH:mm:ss} UTC",
            "Backend render pipeline placeholder",
        };

        return Task.FromResult(BuildPdf(lines));
    }

    private static byte[] BuildPdf(IReadOnlyList<string> lines)
    {
        var content = BuildContent(lines);
        var contentBytes = Encoding.ASCII.GetBytes(content);

        using var stream = new MemoryStream();
        var offsets = new List<long>();

        WriteAscii(stream, "%PDF-1.4\n");

        offsets.Add(stream.Position);
        WriteAscii(stream, "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

        offsets.Add(stream.Position);
        WriteAscii(stream, "2 0 obj\n<< /Type /Pages /Count 1 /Kids [3 0 R] >>\nendobj\n");

        offsets.Add(stream.Position);
        WriteAscii(
            stream,
            "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>\nendobj\n");

        offsets.Add(stream.Position);
        WriteAscii(stream, $"4 0 obj\n<< /Length {contentBytes.Length} >>\nstream\n");
        stream.Write(contentBytes, 0, contentBytes.Length);
        WriteAscii(stream, "\nendstream\nendobj\n");

        offsets.Add(stream.Position);
        WriteAscii(stream, "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n");

        var xrefOffset = stream.Position;
        WriteAscii(stream, $"xref\n0 {offsets.Count + 1}\n");
        WriteAscii(stream, "0000000000 65535 f \n");
        foreach (var offset in offsets)
            WriteAscii(stream, $"{offset:0000000000} 00000 n \n");

        WriteAscii(stream, $"trailer\n<< /Size {offsets.Count + 1} /Root 1 0 R >>\nstartxref\n{xrefOffset}\n%%EOF");
        return stream.ToArray();
    }

    private static string BuildContent(IReadOnlyList<string> lines)
    {
        var builder = new StringBuilder();
        builder.AppendLine("BT");
        builder.AppendLine("/F1 18 Tf");
        builder.AppendLine("50 790 Td");
        builder.AppendLine($"({EscapePdfText(lines[0])}) Tj");
        builder.AppendLine("/F1 11 Tf");

        for (var index = 1; index < lines.Count; index++)
            builder.AppendLine($"0 -24 Td ({EscapePdfText(lines[index])}) Tj");

        builder.AppendLine("ET");
        return builder.ToString();
    }

    private static string EscapePdfText(string value)
        => value
            .Replace("\\", "\\\\", StringComparison.Ordinal)
            .Replace("(", "\\(", StringComparison.Ordinal)
            .Replace(")", "\\)", StringComparison.Ordinal);

    private static string NormalizeText(string? value)
    {
        if (string.IsNullOrWhiteSpace(value))
            return "-";

        var trimmed = value.Trim();
        var normalized = trimmed.Select(ch => ch <= sbyte.MaxValue ? ch : '?').ToArray();
        return new string(normalized);
    }

    private static void WriteAscii(Stream stream, string value)
    {
        var bytes = Encoding.ASCII.GetBytes(value);
        stream.Write(bytes, 0, bytes.Length);
    }
}
