namespace Remodul.Orders.Application.UseCases.Documents.WorkDocumentationPdf;

public sealed class WorkDocumentationPdfLayoutPlanner
{
    private const string AfterClosingNote = "Zakres prac zostal udokumentowany, a finalny stan miejsca po demontazu pokazano w sekcji PO.";

    public WorkDocumentationPdfLayoutDocument Plan(WorkDocumentationPdfDocument document)
    {
        ArgumentNullException.ThrowIfNull(document);

        var drafts = new List<WorkDocumentationPdfPage>
        {
            new(
                PageNumber: 0,
                TotalPages: 0,
                Kind: WorkDocumentationPdfPageKind.Cover,
                Title: "Dokumentacja prac wykonania prac",
                Subtitle: "Dokument odbiorowy dla klienta",
                EmptyNote: null,
                ClosingNote: null,
                SummaryTiles:
                [
                    new WorkDocumentationPdfSummaryTile(
                        "Zakres prac udokumentowany",
                        "Material fotograficzny pokazuje kolejne etapy realizacji."),
                    new WorkDocumentationPdfSummaryTile(
                        "Obiekty pokazane w przebiegu demontazu",
                        "Kazdy obiekt zostal ujety w toku wykonania prac."),
                    new WorkDocumentationPdfSummaryTile(
                        "Stan po zakonczeniu prac pokazany fotograficznie",
                        "Sekcja PO dokumentuje efekt koncowy i uporzadkowanie miejsca."),
                ],
                PhotoGroups: [],
                DuringBlocks: [],
                DisposalItems: []),
        };

        drafts.AddRange(
            BuildPhotoSectionPages(
                WorkDocumentationPdfPageKind.BeforeSection,
                "Przed",
                "Stan wyjsciowy przed rozpoczeciem prac.",
                "Brak finalnych zdjec PRZED do pokazania w dokumentacji prac.",
                document.BeforePhotos,
                prioritizeBreathingSpace: false,
                closingNote: null));
        drafts.AddRange(
            BuildDuringSectionPages(
                WorkDocumentationPdfPageKind.DuringSection,
                "W trakcie",
                "Udokumentowane obiekty w trakcie demontazu.",
                "Brak finalnych obiektow demontazu do pokazania w dokumentacji prac.",
                document.DuringObjects,
                renderEmptyState: true));
        drafts.AddRange(
            BuildDuringSectionPages(
                WorkDocumentationPdfPageKind.ClientWarehouseSection,
                "Przekazane do magazynu klienta",
                "Obiekty przekazane do magazynu klienta i udokumentowane przez brygadziste.",
                emptyNote: string.Empty,
                document.ClientWarehouseObjects,
                renderEmptyState: false));
        drafts.AddRange(
            BuildDisposalSectionPages(document.DisposalItems));
        drafts.AddRange(
            BuildPhotoSectionPages(
                WorkDocumentationPdfPageKind.AfterSection,
                "Po",
                "Efekt koncowy po zakonczeniu prac i uporzadkowaniu miejsca.",
                "Brak finalnych zdjec PO do pokazania w dokumentacji prac.",
                document.AfterPhotos,
                prioritizeBreathingSpace: true,
                closingNote: AfterClosingNote));

        var totalPages = drafts.Count;
        var pages = drafts
            .Select((page, index) => page with { PageNumber = index + 1, TotalPages = totalPages })
            .ToList();

        return new WorkDocumentationPdfLayoutDocument(document, pages);
    }

    private static IReadOnlyList<WorkDocumentationPdfPage> BuildPhotoSectionPages(
        WorkDocumentationPdfPageKind kind,
        string title,
        string subtitle,
        string emptyNote,
        IReadOnlyList<WorkDocumentationPdfPhoto> photos,
        bool prioritizeBreathingSpace,
        string? closingNote)
    {
        if (photos.Count == 0)
        {
            return
            [
                new WorkDocumentationPdfPage(
                    PageNumber: 0,
                    TotalPages: 0,
                    Kind: kind,
                    Title: title,
                    Subtitle: subtitle,
                    EmptyNote: emptyNote,
                    ClosingNote: closingNote,
                    SummaryTiles: [],
                    PhotoGroups: [],
                    DuringBlocks: [],
                    DisposalItems: []),
            ];
        }

        var pages = new List<WorkDocumentationPdfPage>();
        var chunks = prioritizeBreathingSpace
            ? BuildBreathingSpaceChunks(photos)
            : BuildStandardChunks(photos);
        for (var index = 0; index < chunks.Count; index++)
        {
            var chunk = chunks[index];
            pages.Add(
                new WorkDocumentationPdfPage(
                    PageNumber: 0,
                    TotalPages: 0,
                    Kind: kind,
                    Title: title,
                    Subtitle: subtitle,
                    EmptyNote: null,
                    ClosingNote: index == chunks.Count - 1 ? closingNote : null,
                    SummaryTiles: [],
                    PhotoGroups:
                    [
                        new WorkDocumentationPdfPhotoGroup(ResolvePhotoVariant(chunk.Count), chunk),
                    ],
                    DuringBlocks: [],
                    DisposalItems: []));
        }

        return pages;
    }

    private static IReadOnlyList<WorkDocumentationPdfPage> BuildDuringSectionPages(
        WorkDocumentationPdfPageKind kind,
        string title,
        string subtitle,
        string emptyNote,
        IReadOnlyList<WorkDocumentationPdfDuringObject> objects,
        bool renderEmptyState)
    {
        if (objects.Count == 0)
        {
            if (!renderEmptyState)
                return [];

            return
            [
                new WorkDocumentationPdfPage(
                    PageNumber: 0,
                    TotalPages: 0,
                    Kind: kind,
                    Title: title,
                    Subtitle: subtitle,
                    EmptyNote: emptyNote,
                    ClosingNote: null,
                    SummaryTiles: [],
                    PhotoGroups: [],
                    DuringBlocks: [],
                    DisposalItems: []),
            ];
        }

        var pages = new List<WorkDocumentationPdfPage>();
        var compactBuffer = new List<WorkDocumentationPdfDuringBlock>(capacity: 2);

        void FlushCompactBuffer()
        {
            if (compactBuffer.Count == 0)
                return;

            pages.Add(CreateDuringPage(kind, title, subtitle, compactBuffer.ToList()));
            compactBuffer.Clear();
        }

        foreach (var item in objects)
        {
            var blocks = BuildDuringBlocks(item);
            foreach (var block in blocks)
            {
                if (block.Variant == WorkDocumentationPdfDuringBlockVariant.Compact)
                {
                    compactBuffer.Add(block);
                    if (compactBuffer.Count == 2)
                        FlushCompactBuffer();
                    continue;
                }

                FlushCompactBuffer();
                pages.Add(CreateDuringPage(kind, title, subtitle, [block]));
            }
        }

        FlushCompactBuffer();
        return pages;
    }

    private static List<WorkDocumentationPdfDuringBlock> BuildDuringBlocks(WorkDocumentationPdfDuringObject item)
    {
        if (item.ExtraPhotos.Count == 0)
        {
            return
            [
                new WorkDocumentationPdfDuringBlock(
                    Variant: WorkDocumentationPdfDuringBlockVariant.Compact,
                    ObjectId: item.ObjectId,
                    Title: item.Title,
                    Subtitle: item.Subtitle,
                    Shots: item.Shots,
                    ExtraPhotos: []),
            ];
        }

        var blocks = new List<WorkDocumentationPdfDuringBlock>
        {
            new(
                Variant: WorkDocumentationPdfDuringBlockVariant.Showcase,
                ObjectId: item.ObjectId,
                Title: item.Title,
                Subtitle: item.Subtitle,
                Shots: item.Shots,
                ExtraPhotos: item.ExtraPhotos.Take(2).ToList()),
        };

        var remainingExtraPhotos = item.ExtraPhotos.Skip(2).ToList();
        for (var index = 0; index < remainingExtraPhotos.Count; index += 4)
        {
            blocks.Add(
                new WorkDocumentationPdfDuringBlock(
                    Variant: WorkDocumentationPdfDuringBlockVariant.Continuation,
                    ObjectId: item.ObjectId,
                    Title: $"{item.Title} - dodatkowe ujecia",
                    Subtitle: item.Subtitle,
                    Shots: item.Shots,
                    ExtraPhotos: remainingExtraPhotos.Skip(index).Take(4).ToList()));
        }

        return blocks;
    }

    private static WorkDocumentationPdfPage CreateDuringPage(
        WorkDocumentationPdfPageKind kind,
        string title,
        string subtitle,
        IReadOnlyList<WorkDocumentationPdfDuringBlock> blocks)
        => new(
            PageNumber: 0,
            TotalPages: 0,
            Kind: kind,
            Title: title,
            Subtitle: subtitle,
            EmptyNote: null,
            ClosingNote: null,
            SummaryTiles: [],
            PhotoGroups: [],
            DuringBlocks: blocks,
            DisposalItems: []);

    private static IReadOnlyList<WorkDocumentationPdfPage> BuildDisposalSectionPages(
        IReadOnlyList<WorkDocumentationPdfDisposalItem> disposalItems)
    {
        if (disposalItems.Count == 0)
            return [];

        return
        [
            new WorkDocumentationPdfPage(
                PageNumber: 0,
                TotalPages: 0,
                Kind: WorkDocumentationPdfPageKind.DisposalSection,
                Title: "Do utylizacji",
                Subtitle: "Obiekty zgloszone przez koordynatora do utylizacji - nie wchodza do magazynu klienta.",
                EmptyNote: null,
                ClosingNote: null,
                SummaryTiles: [],
                PhotoGroups: [],
                DuringBlocks: [],
                DisposalItems: disposalItems),
        ];
    }

    private static WorkDocumentationPdfPhotoLayoutVariant ResolvePhotoVariant(int count)
        => count switch
        {
            <= 1 => WorkDocumentationPdfPhotoLayoutVariant.PhotoHero,
            2 => WorkDocumentationPdfPhotoLayoutVariant.PhotoGrid2,
            _ => WorkDocumentationPdfPhotoLayoutVariant.PhotoGrid4,
        };

    private static List<IReadOnlyList<WorkDocumentationPdfPhoto>> BuildStandardChunks(IReadOnlyList<WorkDocumentationPdfPhoto> photos)
    {
        var chunks = new List<IReadOnlyList<WorkDocumentationPdfPhoto>>();
        for (var index = 0; index < photos.Count;)
        {
            var remaining = photos.Count - index;
            var take = remaining switch
            {
                1 => 1,
                2 => 2,
                _ => Math.Min(4, remaining),
            };

            chunks.Add(photos.Skip(index).Take(take).ToList());
            index += take;
        }

        return chunks;
    }

    private static List<IReadOnlyList<WorkDocumentationPdfPhoto>> BuildBreathingSpaceChunks(IReadOnlyList<WorkDocumentationPdfPhoto> photos)
    {
        var chunks = new List<IReadOnlyList<WorkDocumentationPdfPhoto>>();
        for (var index = 0; index < photos.Count;)
        {
            var remaining = photos.Count - index;
            var take = remaining == 1 ? 1 : 2;
            chunks.Add(photos.Skip(index).Take(take).ToList());
            index += take;
        }

        return chunks;
    }
}
