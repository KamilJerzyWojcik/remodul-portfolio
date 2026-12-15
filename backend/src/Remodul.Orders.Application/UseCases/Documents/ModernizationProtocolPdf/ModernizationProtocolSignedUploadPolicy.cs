namespace Remodul.Orders.Application.UseCases.Documents.ModernizationProtocolPdf;

public enum ModernizationProtocolSignedPackageKind
{
    Pdf,
    Photos,
}

public sealed record ModernizationProtocolSignedUploadFile(
    string FileName,
    string? ContentType,
    long Length);

public sealed record ModernizationProtocolSignedUploadInput(
    IReadOnlyList<ModernizationProtocolSignedUploadFile> Files);

public sealed record ModernizationProtocolSignedUploadDecision(
    bool Allowed,
    string? Code = null,
    string? Field = null,
    string? Message = null,
    ModernizationProtocolSignedPackageKind? PackageKind = null)
{
    public static ModernizationProtocolSignedUploadDecision Allow(ModernizationProtocolSignedPackageKind packageKind)
        => new(true, PackageKind: packageKind);

    public static ModernizationProtocolSignedUploadDecision Deny(string code, string? field = null, string? message = null)
        => new(false, code, field, message);
}

public static class ModernizationProtocolSignedUploadPolicy
{
    private static readonly HashSet<string> PdfContentTypes = new(StringComparer.OrdinalIgnoreCase)
    {
        "application/pdf",
    };

    private static readonly HashSet<string> PhotoContentTypes = new(StringComparer.OrdinalIgnoreCase)
    {
        "image/jpeg",
        "image/jpg",
        "image/png",
    };

    private static readonly HashSet<string> PhotoExtensions = new(StringComparer.OrdinalIgnoreCase)
    {
        ".jpg",
        ".jpeg",
        ".png",
    };

    public static ModernizationProtocolSignedUploadDecision Validate(ModernizationProtocolSignedUploadInput input)
    {
        if (input.Files.Count == 0)
            return ModernizationProtocolSignedUploadDecision.Deny("VALIDATION_REQUIRED_FIELD", "files", "Required.");

        if (input.Files.Count > ModernizationProtocolVocabulary.MaxSignedPhotoFiles)
        {
            return ModernizationProtocolSignedUploadDecision.Deny(
                "VALIDATION_FILE_COUNT",
                "files",
                $"Maximum file count is {ModernizationProtocolVocabulary.MaxSignedPhotoFiles}.");
        }

        var batchKinds = new HashSet<ModernizationProtocolSignedPackageKind>();
        foreach (var file in input.Files)
        {
            var fileDecision = ValidateFile(file);
            if (!fileDecision.Allowed)
                return fileDecision;

            batchKinds.Add(IsPdf(file)
                ? ModernizationProtocolSignedPackageKind.Pdf
                : ModernizationProtocolSignedPackageKind.Photos);
        }

        if (batchKinds.Count != 1)
            return BatchShapeDenied();

        var packageKind = batchKinds.Single();
        if (packageKind == ModernizationProtocolSignedPackageKind.Pdf && input.Files.Count != 1)
            return BatchShapeDenied("Upload exactly one PDF.");

        return ModernizationProtocolSignedUploadDecision.Allow(packageKind);
    }

    private static ModernizationProtocolSignedUploadDecision ValidateFile(ModernizationProtocolSignedUploadFile file)
    {
        if (file.Length <= 0)
            return ModernizationProtocolSignedUploadDecision.Deny("VALIDATION_REQUIRED_FIELD", "files", "Required.");

        var extension = Path.GetExtension(file.FileName);
        var contentType = file.ContentType?.Trim() ?? string.Empty;

        if (extension.Equals(".pdf", StringComparison.OrdinalIgnoreCase))
        {
            if (file.Length > ModernizationProtocolVocabulary.MaxSignedPdfBytes)
                return TooLarge(ModernizationProtocolVocabulary.MaxSignedPdfBytes);

            return PdfContentTypes.Contains(contentType)
                ? ModernizationProtocolSignedUploadDecision.Allow(ModernizationProtocolSignedPackageKind.Pdf)
                : FileFormatDenied();
        }

        if (!PhotoExtensions.Contains(extension))
            return FileFormatDenied();

        if (file.Length > ModernizationProtocolVocabulary.MaxSignedPhotoBytes)
            return TooLarge(ModernizationProtocolVocabulary.MaxSignedPhotoBytes);

        return PhotoContentTypes.Contains(contentType)
            ? ModernizationProtocolSignedUploadDecision.Allow(ModernizationProtocolSignedPackageKind.Photos)
            : FileFormatDenied();
    }

    private static bool IsPdf(ModernizationProtocolSignedUploadFile file)
        => Path.GetExtension(file.FileName).Equals(".pdf", StringComparison.OrdinalIgnoreCase);

    private static ModernizationProtocolSignedUploadDecision BatchShapeDenied(string? message = null)
        => ModernizationProtocolSignedUploadDecision.Deny(
            "VALIDATION_MODERNIZATION_PROTOCOL_BATCH_SHAPE",
            "files",
            message ?? $"Upload either one PDF or up to {ModernizationProtocolVocabulary.MaxSignedPhotoFiles} JPG/PNG photos.");

    private static ModernizationProtocolSignedUploadDecision FileFormatDenied()
        => ModernizationProtocolSignedUploadDecision.Deny("VALIDATION_FILE_FORMAT", "files", "Allowed: PDF/JPG/PNG.");

    private static ModernizationProtocolSignedUploadDecision TooLarge(int maxBytes)
        => ModernizationProtocolSignedUploadDecision.Deny(
            "VALIDATION_FILE_TOO_LARGE",
            "files",
            $"Maximum size is {maxBytes} bytes.");
}
