using System.Text;
using System.Text.RegularExpressions;
using Remodul.Orders.Application.UseCases.Documents.ModernizationProtocolPdf;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Infrastructure.Persistence;

namespace Remodul.Api.IntegrationTests;

// Manual-only sample generator for the modernization protocol PDF.
// Run with --filter (and remove the [Fact(Skip=…)] attribute locally):
//   dotnet test --filter "FullyQualifiedName~ModernizationProtocolPdfSampleGenerator"
//
// Produces three PDFs that together validate the Slice 2b single-page
// budget. Every PDF must report /Count 1 in its Pages root, regardless
// of how much content the notes section carries:
//   slice2b-sample-A.pdf  — empty notes, no missing objects
//   slice2b-sample-B.pdf  — 200-char notes + 3 missing objects
//   slice2b-sample-C.pdf  — 600-char notes + 8 missing objects
public sealed class ModernizationProtocolPdfSampleGenerator
{
    [Fact(Skip = "Manual sample generator — remove Skip locally and run with --filter")]
    public async Task Generate_sample_pdfs()
    {
        var htmlRenderer = new OrdersModernizationProtocolPdfHtmlRenderer();
        var pdfRenderer = new PlaywrightOrdersGeneratedModernizationProtocolPdfRenderer();

        var samplesDir = Path.Combine(
            LocateRepoRoot(),
            "browser-test-results",
            "20260525-protocol-implementation-plan",
            "samples");
        Directory.CreateDirectory(samplesDir);

        var cases = new (string Suffix, ModernizationProtocolPdfDocument Doc)[]
        {
            ("A", BuildCaseA()),
            ("B", BuildCaseB()),
            ("C", BuildCaseC()),
        };

        foreach (var (suffix, doc) in cases)
        {
            var html = htmlRenderer.Render(doc);
            var pdfBytes = await pdfRenderer.Render(
                new GeneratedModernizationProtocolPdfRenderRequest(
                    Html: html,
                    DocumentTitle: "Protokol Example demontaz",
                    OrderNumber: doc.Metadata.OrderNumber,
                    ContractorCompanyName: doc.Metadata.ContractorCompanyName,
                    GeneratedAtUtc: doc.Metadata.GeneratedAtUtc),
                CancellationToken.None);

            await File.WriteAllTextAsync(Path.Combine(samplesDir, $"slice2b-sample-{suffix}.html"), html);
            await File.WriteAllBytesAsync(Path.Combine(samplesDir, $"slice2b-sample-{suffix}.pdf"), pdfBytes);

            Assert.True(pdfBytes.Length > 5_000, $"Sample {suffix}: PDF too small ({pdfBytes.Length} bytes) — Playwright probably did not render.");

            var pageCount = ExtractPageCount(pdfBytes);
            Assert.True(pageCount == 1, $"Sample {suffix}: expected /Count 1, got {pageCount}. Layout still overflows.");
        }
    }

    private static int ExtractPageCount(byte[] pdfBytes)
    {
        // Parse "/Count N" from the Pages root. Playwright PDFs keep
        // page tree metadata uncompressed even when streams are
        // flate-encoded, so a regex over ASCII view is sufficient.
        var ascii = Encoding.ASCII.GetString(pdfBytes);
        var match = Regex.Match(ascii, @"/Type\s*/Pages[^>]*?/Count\s+(\d+)");
        if (match.Success && int.TryParse(match.Groups[1].Value, out var pages))
            return pages;
        // Fallback: count /Type /Page tokens (excluding /Pages).
        return Regex.Matches(ascii, @"/Type\s*/Page(?![s/])").Count;
    }

    private static ModernizationProtocolPdfDocument BuildCaseA()
        => BuildDocument(
            suffix: "A",
            deliveries: new List<ProtocolDeliveryObjectInput>
            {
                new("Klimatyzacja", TransportToWarehouse: true, IsMissingOnStore: false, IsCancelled: false),
                new("Agregat chłodniczy", TransportToWarehouse: true, IsMissingOnStore: false, IsCancelled: false),
            },
            additionalInformation: string.Empty);

    private static ModernizationProtocolPdfDocument BuildCaseB()
        => BuildDocument(
            suffix: "B",
            deliveries: new List<ProtocolDeliveryObjectInput>
            {
                new("Klimatyzacja", TransportToWarehouse: true, IsMissingOnStore: false, IsCancelled: false),
                new("Klimatyzacja", TransportToWarehouse: true, IsMissingOnStore: false, IsCancelled: false),
                new("Agregat chłodniczy", TransportToWarehouse: true, IsMissingOnStore: false, IsCancelled: false),
                new("Roller grill", TransportToWarehouse: false, IsMissingOnStore: false, IsCancelled: false),
                new("Mikrofalówka", TransportToWarehouse: true, IsMissingOnStore: true, IsCancelled: false),
                new("Szafka na papierosy", TransportToWarehouse: true, IsMissingOnStore: true, IsCancelled: false),
                new("Boks kasowy", TransportToWarehouse: true, IsMissingOnStore: true, IsCancelled: false),
                new("Regał chłodniczy bez drzwi", TransportToWarehouse: true, IsMissingOnStore: false, IsCancelled: false),
                new("Regał chłodniczy bez drzwi", TransportToWarehouse: true, IsMissingOnStore: false, IsCancelled: false),
            },
            additionalInformation: "Demontaż w godzinach 8-16. Wymagana maska FFP2. Klucze do odbioru w recepcji, kod 1234. Po pracach uporządkować miejsce, zostawić czysto.");

    private static ModernizationProtocolPdfDocument BuildCaseC()
        => BuildDocument(
            suffix: "C",
            deliveries: new List<ProtocolDeliveryObjectInput>
            {
                new("Klimatyzacja", TransportToWarehouse: true, IsMissingOnStore: false, IsCancelled: false),
                new("Klimatyzacja", TransportToWarehouse: true, IsMissingOnStore: false, IsCancelled: false),
                new("Agregat chłodniczy", TransportToWarehouse: true, IsMissingOnStore: false, IsCancelled: false),
                new("Roller grill", TransportToWarehouse: false, IsMissingOnStore: false, IsCancelled: false),
                new("Mikrofalówka", TransportToWarehouse: true, IsMissingOnStore: true, IsCancelled: false),
                new("Szafka na papierosy", TransportToWarehouse: true, IsMissingOnStore: true, IsCancelled: false),
                new("Boks kasowy", TransportToWarehouse: true, IsMissingOnStore: true, IsCancelled: false),
                new("Kawomat", TransportToWarehouse: true, IsMissingOnStore: true, IsCancelled: false),
                new("Piec MCH", TransportToWarehouse: true, IsMissingOnStore: true, IsCancelled: false),
                new("Lodówka podblatowa", TransportToWarehouse: true, IsMissingOnStore: true, IsCancelled: false),
                new("Wizualizacja wewnętrzna", TransportToWarehouse: true, IsMissingOnStore: true, IsCancelled: false),
                new("Wizualizacja zewnętrzna", TransportToWarehouse: true, IsMissingOnStore: true, IsCancelled: false),
                new("Regał chłodniczy bez drzwi", TransportToWarehouse: true, IsMissingOnStore: false, IsCancelled: false),
                new("Regał chłodniczy bez drzwi", TransportToWarehouse: true, IsMissingOnStore: false, IsCancelled: false),
                new("Regał chłodniczy bez drzwi", TransportToWarehouse: true, IsMissingOnStore: false, IsCancelled: false),
            },
            additionalInformation: "Demontaż całego lokalu w godzinach 8-16. Wymagana maska FFP2 oraz rękawice. Klucze do odbioru w recepcji u Pani Anny, kod do drzwi 1234. Po pracach uporządkować miejsce, zostawić czysto, zabezpieczyć przewody. Sprzęt do magazynu ma być zapakowany w folię bąbelkową. Agregat chłodniczy odłączać tylko po wyłączeniu zasilania w skrzynce w pomieszczeniu obok. Klimatyzacje zdjąć z dwiema osobami — duży ciężar. Klient prosi o wcześniejszą informację SMS gdy zaczynamy.");

    private static ModernizationProtocolPdfDocument BuildDocument(
        string suffix,
        List<ProtocolDeliveryObjectInput> deliveries,
        string additionalInformation)
    {
        var catalogNames = OrdersWarehouseDeliveryObjectCatalog.Items
            .Select(item => item.Name)
            .ToList();
        var catalogRows = ProtocolMarkerResolver.Resolve(catalogNames, deliveries);

        return new ModernizationProtocolPdfDocument(
            Metadata: new ModernizationProtocolPdfMetadata(
                OrderNumber: $"ZLV2-20260525-SAMPLE-{suffix}",
                ContractorCompanyName: "EXAMPLE POLSKA SP. Z O.O.",
                Location: "Leszno, ul. Sikorskiego 1",
                ExecutionDateLabel: "08.06.2026",
                GeneratedAtUtc: new DateTimeOffset(2026, 5, 25, 12, 0, 0, TimeSpan.Zero)),
            Branding: new ModernizationProtocolPdfBranding(
                CompanyName: "EXAMPLE POLSKA SP. Z O.O.",
                LogoDataUrl: null),
            ActivityDescription: "Likwidacja",
            CatalogItems: catalogRows,
            AdditionalInformation: additionalInformation);
    }

    private static string LocateRepoRoot()
    {
        // Remodul.sln lives at backend/ — walk one extra level up to the
        // git repo root so browser-test-results/ lands next to the other
        // session artifacts and not inside backend/.
        var dir = new DirectoryInfo(AppContext.BaseDirectory);
        while (dir is not null && !File.Exists(Path.Combine(dir.FullName, "Remodul.sln")))
            dir = dir.Parent;
        return dir?.Parent?.FullName ?? throw new InvalidOperationException("Could not locate repo root.");
    }
}
