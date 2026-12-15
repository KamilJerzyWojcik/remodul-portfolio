namespace Remodul.Orders.Application.UseCases.Documents.ModernizationProtocolPdf;

// Shared wire constants for the modernization protocol state machine.
// Centralised so handler / reader / projection stay in sync.
public static class ModernizationProtocolVocabulary
{
    public const string HistoryEventType = "ModernizationProtocolUpdated";

    public const string ReviewStatusPending = "pending";
    public const string ReviewStatusApproved = "approved";
    public const string ReviewStatusRevisionRequested = "revision_requested";

    public const string StorageFolderGenerated = "generated-modernization-protocol";
    public const string StorageFolderSigned = "signed-modernization-protocol";

    public const int MaxSignedPdfBytes = 5 * 1024 * 1024;
    public const int MaxSignedPhotoBytes = 5 * 1024 * 1024;
    public const int MaxSignedPhotoFiles = 50;
    public const int MaxSignedPackageBytes = MaxSignedPhotoBytes * MaxSignedPhotoFiles;
    public const int MaxReviewNoteLength = 500;
    public const string PdfContentType = "application/pdf";
    public const string ZipContentType = "application/zip";
    public const string PackageKindPdf = "pdf";
    public const string PackageKindPhotos = "photos";
}
