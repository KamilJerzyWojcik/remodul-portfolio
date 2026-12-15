using Remodul.Orders.Application.UseCases.Documents.WorkDocumentationPdf;

namespace Remodul.Orders.Application.UnitTests;

public sealed class WorkDocumentationPdfLayoutPlannerTests
{
    [Fact]
    public void Plan_creates_acceptance_cover_and_three_main_sections_even_when_sections_are_empty()
    {
        var planner = new WorkDocumentationPdfLayoutPlanner();
        var document = CreateDocument([], [], [], []);

        var result = planner.Plan(document);

        Assert.Equal(4, result.Pages.Count);
        Assert.Collection(
            result.Pages,
            page =>
            {
                Assert.Equal(WorkDocumentationPdfPageKind.Cover, page.Kind);
                Assert.Equal("Dokumentacja prac wykonania prac", page.Title);
                Assert.Equal("Dokument odbiorowy dla klienta", page.Subtitle);
                Assert.Collection(
                    page.SummaryTiles,
                    tile => Assert.Equal("Zakres prac udokumentowany", tile.Title),
                    tile => Assert.Equal("Obiekty pokazane w przebiegu demontazu", tile.Title),
                    tile => Assert.Equal("Stan po zakonczeniu prac pokazany fotograficznie", tile.Title));
            },
            page =>
            {
                Assert.Equal(WorkDocumentationPdfPageKind.BeforeSection, page.Kind);
                Assert.Equal("Przed", page.Title);
                Assert.Equal("Stan wyjsciowy przed rozpoczeciem prac.", page.Subtitle);
                Assert.Equal("Brak finalnych zdjec PRZED do pokazania w dokumentacji prac.", page.EmptyNote);
            },
            page =>
            {
                Assert.Equal(WorkDocumentationPdfPageKind.DuringSection, page.Kind);
                Assert.Equal("W trakcie", page.Title);
                Assert.Equal("Udokumentowane obiekty w trakcie demontazu.", page.Subtitle);
                Assert.Equal("Brak finalnych obiektow demontazu do pokazania w dokumentacji prac.", page.EmptyNote);
            },
            page =>
            {
                Assert.Equal(WorkDocumentationPdfPageKind.AfterSection, page.Kind);
                Assert.Equal("Po", page.Title);
                Assert.Equal("Efekt koncowy po zakonczeniu prac i uporzadkowaniu miejsca.", page.Subtitle);
                Assert.Equal("Brak finalnych zdjec PO do pokazania w dokumentacji prac.", page.EmptyNote);
            });
    }

    [Fact]
    public void Plan_uses_deterministic_photo_variants_for_before_and_larger_closing_frames_for_after_sections()
    {
        var planner = new WorkDocumentationPdfLayoutPlanner();
        var document = CreateDocument(
            [CreatePhoto("before-1")],
            [],
            [],
            [
                CreatePhoto("after-1"),
                CreatePhoto("after-2"),
                CreatePhoto("after-3"),
                CreatePhoto("after-4"),
                CreatePhoto("after-5"),
            ]);

        var result = planner.Plan(document);
        var beforePages = result.Pages.Where(page => page.Kind == WorkDocumentationPdfPageKind.BeforeSection).ToList();
        var afterPages = result.Pages.Where(page => page.Kind == WorkDocumentationPdfPageKind.AfterSection).ToList();

        Assert.Single(beforePages);
        Assert.Single(beforePages[0].PhotoGroups);
        Assert.Equal(WorkDocumentationPdfPhotoLayoutVariant.PhotoHero, beforePages[0].PhotoGroups[0].Variant);
        Assert.Single(beforePages[0].PhotoGroups[0].Photos);

        Assert.Equal(3, afterPages.Count);
        Assert.All(afterPages.Take(2), page => Assert.Equal(WorkDocumentationPdfPhotoLayoutVariant.PhotoGrid2, page.PhotoGroups[0].Variant));
        Assert.All(afterPages.Take(2), page => Assert.Equal(2, page.PhotoGroups[0].Photos.Count));
        Assert.Equal(WorkDocumentationPdfPhotoLayoutVariant.PhotoHero, afterPages[2].PhotoGroups[0].Variant);
        Assert.Single(afterPages[2].PhotoGroups[0].Photos);
        Assert.Equal(
            "Zakres prac zostal udokumentowany, a finalny stan miejsca po demontazu pokazano w sekcji PO.",
            afterPages[2].ClosingNote);
    }

    [Fact]
    public void Plan_places_two_compact_objects_on_one_page_and_uses_showcase_blocks_for_photo_rich_objects()
    {
        var planner = new WorkDocumentationPdfLayoutPlanner();
        var document = CreateDocument(
            [],
            [
                CreateObject("compact-1", 0),
                CreateObject("compact-2", 0),
                CreateObject("detailed-1", 5),
            ],
            [],
            []);

        var result = planner.Plan(document);
        var duringPages = result.Pages.Where(page => page.Kind == WorkDocumentationPdfPageKind.DuringSection).ToList();

        Assert.Equal(3, duringPages.Count);
        Assert.Equal(2, duringPages[0].DuringBlocks.Count);
        Assert.All(duringPages[0].DuringBlocks, block => Assert.Equal(WorkDocumentationPdfDuringBlockVariant.Compact, block.Variant));

        Assert.Single(duringPages[1].DuringBlocks);
        Assert.Equal(WorkDocumentationPdfDuringBlockVariant.Showcase, duringPages[1].DuringBlocks[0].Variant);
        Assert.Equal(2, duringPages[1].DuringBlocks[0].ExtraPhotos.Count);

        Assert.Single(duringPages[2].DuringBlocks);
        Assert.Equal(WorkDocumentationPdfDuringBlockVariant.Continuation, duringPages[2].DuringBlocks[0].Variant);
        Assert.Equal(3, duringPages[2].DuringBlocks[0].ExtraPhotos.Count);
    }

    [Fact]
    public void Plan_places_client_warehouse_section_after_regular_during_section_and_before_after_section()
    {
        var planner = new WorkDocumentationPdfLayoutPlanner();
        var document = CreateDocument(
            [],
            [CreateObject("during-1", 0)],
            [CreateObject("warehouse-1", 1)],
            [CreatePhoto("after-1")]);

        var result = planner.Plan(document);

        Assert.Collection(
            result.Pages,
            page => Assert.Equal(WorkDocumentationPdfPageKind.Cover, page.Kind),
            page => Assert.Equal(WorkDocumentationPdfPageKind.BeforeSection, page.Kind),
            page => Assert.Equal(WorkDocumentationPdfPageKind.DuringSection, page.Kind),
            page =>
            {
                Assert.Equal(WorkDocumentationPdfPageKind.ClientWarehouseSection, page.Kind);
                Assert.Equal("Przekazane do magazynu klienta", page.Title);
                Assert.Equal("Obiekty przekazane do magazynu klienta i udokumentowane przez brygadziste.", page.Subtitle);
            },
            page => Assert.Equal(WorkDocumentationPdfPageKind.AfterSection, page.Kind));
    }

    [Fact]
    public void Plans_disposal_section_after_client_warehouse_when_items_present()
    {
        var planner = new WorkDocumentationPdfLayoutPlanner();
        var document = CreateDocument(
            [],
            [CreateObject("during-1", 0)],
            [CreateObject("warehouse-1", 0)],
            [CreatePhoto("after-1")],
            disposalItems:
            [
                new WorkDocumentationPdfDisposalItem("Regaly biale", 3),
                new WorkDocumentationPdfDisposalItem("Lada", 1),
            ]);

        var result = planner.Plan(document);

        Assert.Collection(
            result.Pages,
            page => Assert.Equal(WorkDocumentationPdfPageKind.Cover, page.Kind),
            page => Assert.Equal(WorkDocumentationPdfPageKind.BeforeSection, page.Kind),
            page => Assert.Equal(WorkDocumentationPdfPageKind.DuringSection, page.Kind),
            page => Assert.Equal(WorkDocumentationPdfPageKind.ClientWarehouseSection, page.Kind),
            page =>
            {
                Assert.Equal(WorkDocumentationPdfPageKind.DisposalSection, page.Kind);
                Assert.Equal("Do utylizacji", page.Title);
                Assert.Equal(2, page.DisposalItems.Count);
                Assert.Equal("Regaly biale", page.DisposalItems[0].Name);
                Assert.Equal(3, page.DisposalItems[0].Quantity);
                Assert.Equal("Lada", page.DisposalItems[1].Name);
            },
            page => Assert.Equal(WorkDocumentationPdfPageKind.AfterSection, page.Kind));
    }

    [Fact]
    public void Does_not_render_disposal_section_when_list_empty()
    {
        var planner = new WorkDocumentationPdfLayoutPlanner();
        var document = CreateDocument([], [], [], [CreatePhoto("after-1")]);

        var result = planner.Plan(document);

        Assert.DoesNotContain(result.Pages, page => page.Kind == WorkDocumentationPdfPageKind.DisposalSection);
    }

    private static WorkDocumentationPdfDocument CreateDocument(
        IReadOnlyList<WorkDocumentationPdfPhoto> beforePhotos,
        IReadOnlyList<WorkDocumentationPdfDuringObject> duringObjects,
        IReadOnlyList<WorkDocumentationPdfDuringObject> clientWarehouseObjects,
        IReadOnlyList<WorkDocumentationPdfPhoto> afterPhotos,
        IReadOnlyList<WorkDocumentationPdfDisposalItem>? disposalItems = null)
        => new(
            new WorkDocumentationPdfMetadata(
                OrderNumber: "ZL-42",
                ClientCompanyName: "Klient",
                ContractorCompanyName: "Wykonawca",
                Location: "Warszawa",
                ExecutionDateLabel: "2026-03-24",
                IsDraft: true),
            new WorkDocumentationPdfBranding(
                CompanyName: "Wykonawca",
                LogoDataUrl: null,
                WatermarkText: "Wykonawca",
                DraftBadgeText: "Wersja robocza"),
            beforePhotos,
            duringObjects,
            clientWarehouseObjects,
            disposalItems ?? [],
            afterPhotos);

    private static WorkDocumentationPdfPhoto CreatePhoto(string id)
        => new(
            Id: id,
            Tags: [id],
            TimestampLabel: "24.03.2026 10:15",
            DataUrl: $"data:image/jpeg;base64,{id}");

    private static WorkDocumentationPdfDuringObject CreateObject(string objectId, int extraPhotosCount)
        => new(
            ObjectId: objectId,
            Title: objectId,
            Subtitle: "Demontaz",
            Shots:
            [
                new WorkDocumentationPdfDuringShot("front", "Front", CreatePhoto($"{objectId}-front")),
                new WorkDocumentationPdfDuringShot("left", "Left", CreatePhoto($"{objectId}-left")),
                new WorkDocumentationPdfDuringShot("right", "Right", CreatePhoto($"{objectId}-right")),
                new WorkDocumentationPdfDuringShot("back", "Back", CreatePhoto($"{objectId}-back")),
            ],
            ExtraPhotos: Enumerable.Range(1, extraPhotosCount)
                .Select(index => CreatePhoto($"{objectId}-extra-{index}"))
                .ToList());
}
