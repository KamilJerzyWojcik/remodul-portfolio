namespace Remodul.Orders.Application.UseCases.Documents.WorkDocumentationPdf;

public sealed record WorkDocumentationPdfDocument(
    WorkDocumentationPdfMetadata Metadata,
    WorkDocumentationPdfBranding Branding,
    IReadOnlyList<WorkDocumentationPdfPhoto> BeforePhotos,
    IReadOnlyList<WorkDocumentationPdfDuringObject> DuringObjects,
    IReadOnlyList<WorkDocumentationPdfDuringObject> ClientWarehouseObjects,
    IReadOnlyList<WorkDocumentationPdfDisposalItem> DisposalItems,
    IReadOnlyList<WorkDocumentationPdfPhoto> AfterPhotos);

public sealed record WorkDocumentationPdfDisposalItem(string Name, int Quantity);

public sealed record WorkDocumentationPdfMetadata(
    string OrderNumber,
    string ClientCompanyName,
    string ContractorCompanyName,
    string Location,
    string ExecutionDateLabel,
    bool IsDraft);

public sealed record WorkDocumentationPdfBranding(
    string CompanyName,
    string? LogoDataUrl,
    string WatermarkText,
    string? DraftBadgeText);

public sealed record WorkDocumentationPdfPhoto(
    string Id,
    IReadOnlyList<string> Tags,
    string TimestampLabel,
    string? DataUrl);

public sealed record WorkDocumentationPdfDuringObject(
    string ObjectId,
    string Title,
    string? Subtitle,
    IReadOnlyList<WorkDocumentationPdfDuringShot> Shots,
    IReadOnlyList<WorkDocumentationPdfPhoto> ExtraPhotos);

public sealed record WorkDocumentationPdfDuringShot(
    string SlotKey,
    string SlotLabel,
    WorkDocumentationPdfPhoto? Photo);

public sealed record WorkDocumentationPdfLayoutDocument(
    WorkDocumentationPdfDocument Source,
    IReadOnlyList<WorkDocumentationPdfPage> Pages);

public sealed record WorkDocumentationPdfPage(
    int PageNumber,
    int TotalPages,
    WorkDocumentationPdfPageKind Kind,
    string Title,
    string? Subtitle,
    string? EmptyNote,
    string? ClosingNote,
    IReadOnlyList<WorkDocumentationPdfSummaryTile> SummaryTiles,
    IReadOnlyList<WorkDocumentationPdfPhotoGroup> PhotoGroups,
    IReadOnlyList<WorkDocumentationPdfDuringBlock> DuringBlocks,
    IReadOnlyList<WorkDocumentationPdfDisposalItem> DisposalItems);

public sealed record WorkDocumentationPdfSummaryTile(
    string Title,
    string Description);

public sealed record WorkDocumentationPdfPhotoGroup(
    WorkDocumentationPdfPhotoLayoutVariant Variant,
    IReadOnlyList<WorkDocumentationPdfPhoto> Photos);

public sealed record WorkDocumentationPdfDuringBlock(
    WorkDocumentationPdfDuringBlockVariant Variant,
    string ObjectId,
    string Title,
    string? Subtitle,
    IReadOnlyList<WorkDocumentationPdfDuringShot> Shots,
    IReadOnlyList<WorkDocumentationPdfPhoto> ExtraPhotos);

public enum WorkDocumentationPdfPageKind
{
    Cover,
    BeforeSection,
    DuringSection,
    ClientWarehouseSection,
    DisposalSection,
    AfterSection,
}

public enum WorkDocumentationPdfPhotoLayoutVariant
{
    PhotoHero,
    PhotoGrid2,
    PhotoGrid4,
}

public enum WorkDocumentationPdfDuringBlockVariant
{
    Compact,
    Showcase,
    Continuation,
}
