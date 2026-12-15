using Remodul.Orders.Application.UseCases.Documents.WorkDocumentationPdf;
using Remodul.Orders.Infrastructure.Persistence;

namespace Remodul.Api.UnitTests;

public sealed class OrdersWorkDocumentationPdfHtmlRendererTests
{
    [Fact]
    public void Render_uses_responsive_rectangular_branding_for_contractor_logo()
    {
        var renderer = new OrdersWorkDocumentationPdfHtmlRenderer();
        var document = new WorkDocumentationPdfLayoutDocument(
            Source: CreateDocument() with
            {
                Branding = new WorkDocumentationPdfBranding(
                    CompanyName: "Wykonawca prostokatny",
                    LogoDataUrl: "data:image/png;base64,wide-logo",
                    WatermarkText: "WYKONAWCA",
                    DraftBadgeText: null),
            },
            Pages:
            [
                new WorkDocumentationPdfPage(
                    PageNumber: 1,
                    TotalPages: 1,
                    Kind: WorkDocumentationPdfPageKind.Cover,
                    Title: "Dokumentacja prac wykonania prac",
                    Subtitle: "Dokument odbiorowy dla klienta",
                    EmptyNote: null,
                    ClosingNote: null,
                    SummaryTiles: [],
                    PhotoGroups: [],
                    DuringBlocks: [],
                    DisposalItems: []),
            ]);

        var html = renderer.Render(document);

        Assert.Contains("class=\"brand-mark\"", html, StringComparison.Ordinal);
        Assert.Contains("object-fit: contain", html, StringComparison.Ordinal);
        Assert.Contains("max-width: 100%", html, StringComparison.Ordinal);
        Assert.Contains("max-height: 100%", html, StringComparison.Ordinal);
        Assert.DoesNotContain(".brand-logo { object-fit: cover", html, StringComparison.Ordinal);
    }

    [Fact]
    public void Render_outputs_acceptance_cover_highlights_showcase_layout_and_closing_note()
    {
        var renderer = new OrdersWorkDocumentationPdfHtmlRenderer();
        var document = new WorkDocumentationPdfLayoutDocument(
            Source: CreateDocument(),
            Pages:
            [
                new WorkDocumentationPdfPage(
                    PageNumber: 1,
                    TotalPages: 3,
                    Kind: WorkDocumentationPdfPageKind.Cover,
                    Title: "Dokumentacja prac wykonania prac",
                    Subtitle: "Dokument odbiorowy dla klienta",
                    EmptyNote: null,
                    ClosingNote: null,
                    SummaryTiles:
                    [
                        new WorkDocumentationPdfSummaryTile("Zakres prac udokumentowany", "Material fotograficzny pokazuje kolejne etapy realizacji."),
                        new WorkDocumentationPdfSummaryTile("Obiekty pokazane w przebiegu demontazu", "Kazdy obiekt zostal ujety w toku wykonania prac."),
                        new WorkDocumentationPdfSummaryTile("Stan po zakonczeniu prac pokazany fotograficznie", "Sekcja PO dokumentuje efekt koncowy i uporzadkowanie miejsca."),
                    ],
                    PhotoGroups: [],
                    DuringBlocks: [],
                    DisposalItems: []),
                new WorkDocumentationPdfPage(
                    PageNumber: 2,
                    TotalPages: 3,
                    Kind: WorkDocumentationPdfPageKind.DuringSection,
                    Title: "W trakcie",
                    Subtitle: "Udokumentowane obiekty w trakcie demontazu.",
                    EmptyNote: null,
                    ClosingNote: null,
                    SummaryTiles: [],
                    PhotoGroups: [],
                    DuringBlocks:
                    [
                        new WorkDocumentationPdfDuringBlock(
                            Variant: WorkDocumentationPdfDuringBlockVariant.Showcase,
                            ObjectId: "object-1",
                            Title: "Jednostka zewnetrzna",
                            Subtitle: "Udokumentowany przebieg demontazu",
                            Shots:
                            [
                                new WorkDocumentationPdfDuringShot("front", "Przod", CreatePhoto("front")),
                                new WorkDocumentationPdfDuringShot("left", "Lewa strona", CreatePhoto("left")),
                                new WorkDocumentationPdfDuringShot("right", "Prawa strona", CreatePhoto("right")),
                                new WorkDocumentationPdfDuringShot("back", "Tyl", CreatePhoto("back")),
                            ],
                            ExtraPhotos:
                            [
                                CreatePhoto("extra-1"),
                                CreatePhoto("extra-2"),
                            ]),
                    ],
                    DisposalItems: []),
                new WorkDocumentationPdfPage(
                    PageNumber: 3,
                    TotalPages: 3,
                    Kind: WorkDocumentationPdfPageKind.AfterSection,
                    Title: "Po",
                    Subtitle: "Efekt koncowy po zakonczeniu prac i uporzadkowaniu miejsca.",
                    EmptyNote: null,
                    ClosingNote: "Zakres prac zostal udokumentowany, a finalny stan miejsca po demontazu pokazano w sekcji PO.",
                    SummaryTiles: [],
                    PhotoGroups:
                    [
                        new WorkDocumentationPdfPhotoGroup(WorkDocumentationPdfPhotoLayoutVariant.PhotoHero, [CreatePhoto("after-1")]),
                    ],
                    DuringBlocks: [],
                    DisposalItems: []),
                new WorkDocumentationPdfPage(
                    PageNumber: 4,
                    TotalPages: 4,
                    Kind: WorkDocumentationPdfPageKind.ClientWarehouseSection,
                    Title: "Przekazane do magazynu klienta",
                    Subtitle: "Obiekty przekazane do magazynu klienta i udokumentowane przez brygadziste.",
                    EmptyNote: null,
                    ClosingNote: null,
                    SummaryTiles: [],
                    PhotoGroups: [],
                    DuringBlocks:
                    [
                        new WorkDocumentationPdfDuringBlock(
                            Variant: WorkDocumentationPdfDuringBlockVariant.Showcase,
                            ObjectId: "warehouse-1",
                            Title: "Regał wejściowy",
                            Subtitle: "Magazyn klienta • Do przekazania",
                            Shots:
                            [
                                new WorkDocumentationPdfDuringShot("front", "Przod", CreatePhoto("warehouse-front", "sala", "tabliczka", "zaplecze")),
                                new WorkDocumentationPdfDuringShot("left", "Lewa strona", null),
                                new WorkDocumentationPdfDuringShot("right", "Prawa strona", null),
                                new WorkDocumentationPdfDuringShot("back", "Tyl", null),
                            ],
                            ExtraPhotos: []),
                    ],
                    DisposalItems: []),
            ]);

        var html = renderer.Render(document);

        Assert.Contains("Dokumentacja prac wykonania prac", html);
        Assert.Contains("Dokument odbiorowy dla klienta", html);
        Assert.Contains("Zakres prac udokumentowany", html);
        Assert.Contains("trust-tile", html);
        Assert.Contains("variant-showcase", html);
        Assert.Contains("showcase-stage", html);
        Assert.Contains("Przekazane do magazynu klienta", html);
        Assert.Contains("sala • tabliczka • zaplecze", html);
        Assert.DoesNotContain("<div class=\"photo-tags\"></div>", html, StringComparison.Ordinal);
        Assert.Contains("Zakres prac zostal udokumentowany, a finalny stan miejsca po demontazu pokazano w sekcji PO.", html);
    }

    private static WorkDocumentationPdfDocument CreateDocument()
        => new(
            Metadata: new WorkDocumentationPdfMetadata(
                OrderNumber: "ZL-42",
                ClientCompanyName: "Klient testowy",
                ContractorCompanyName: "Wykonawca testowy",
                Location: "Warszawa",
                ExecutionDateLabel: "01.04.2026",
                IsDraft: false),
            Branding: new WorkDocumentationPdfBranding(
                CompanyName: "Wykonawca testowy",
                LogoDataUrl: null,
                WatermarkText: "WYKONAWCA",
                DraftBadgeText: null),
            BeforePhotos: [],
            DuringObjects: [],
            ClientWarehouseObjects: [],
            DisposalItems: [],
            AfterPhotos: []);

    private static WorkDocumentationPdfPhoto CreatePhoto(string id, params string[] tags)
        => new(
            Id: id,
            Tags: tags.Length == 0 ? [id] : tags,
            TimestampLabel: "01.04.2026 10:15",
            DataUrl: $"data:image/jpeg;base64,{id}");
}
