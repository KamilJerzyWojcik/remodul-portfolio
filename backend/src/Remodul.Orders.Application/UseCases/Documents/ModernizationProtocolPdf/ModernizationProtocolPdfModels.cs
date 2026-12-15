namespace Remodul.Orders.Application.UseCases.Documents.ModernizationProtocolPdf;

// Source-of-truth shapes for the Modernization Protocol PDF render pipeline.
// Mirrors WorkDocumentationPdfModels but for the Example paper protocol layout:
// 24-object catalog grid + activity description + additional info + signature boxes.

public sealed record ModernizationProtocolPdfDocument(
    ModernizationProtocolPdfMetadata Metadata,
    ModernizationProtocolPdfBranding Branding,
    string ActivityDescription,
    IReadOnlyList<ModernizationProtocolPdfCatalogItem> CatalogItems,
    string AdditionalInformation);

public sealed record ModernizationProtocolPdfMetadata(
    string OrderNumber,
    string ContractorCompanyName,
    string Location,
    string ExecutionDateLabel,
    DateTimeOffset GeneratedAtUtc);

public sealed record ModernizationProtocolPdfBranding(
    string CompanyName,
    string? LogoDataUrl);

// One row in the 24-object catalog grid. Marker drives the visual badge and
// whether the optional quantity is shown.
public sealed record ModernizationProtocolPdfCatalogItem(
    string Name,
    ModernizationProtocolMarker Marker,
    int? Quantity);

public enum ModernizationProtocolMarker
{
    // Default state: object from the 24-item catalog that was NOT placed
    // on this order. "Zostaje na sklepie u klienta".
    Stays,

    // Object IS on the order in WarehouseDeliveryObject list, will be
    // transported to the client warehouse. Quantity is the number of units.
    // "Wywoz na magazyn klienta".
    TransportToWarehouse,

    // Object IS on the order but handled on-site (no transport).
    // Distinguishing flag arrives in Slice 2 (OrderV2WarehouseDeliveryObject.transportToWarehouse).
    // "Zabrano" - handled on-site without client warehouse transport.
    PerformedOnSite,

    // Object IS on the order but the foreman marked it as missing
    // ("Obiektu nie ma na sklepie" toggle in K2).
    // "Nie ma na sklepie".
    NotOnSite,

    // Object IS on the order but foreman explicitly cancelled the work for it
    // with a reason. "Nie wykonano".
    NotPerformed,
}
