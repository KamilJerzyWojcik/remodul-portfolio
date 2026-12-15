using Remodul.Orders.Application.UseCases.Documents.ModernizationProtocolPdf;
using Remodul.Orders.Infrastructure.Persistence;

namespace Remodul.Api.UnitTests;

public sealed class OrdersModernizationProtocolPdfHtmlRendererTests
{
    [Fact]
    public void Render_uses_zabrano_copy_and_hides_redundant_cancelled_list()
    {
        var renderer = new OrdersModernizationProtocolPdfHtmlRenderer();
        var document = new ModernizationProtocolPdfDocument(
            Metadata: new ModernizationProtocolPdfMetadata(
                OrderNumber: "ZLV2-TEST-1",
                ContractorCompanyName: "EXAMPLE POLSKA SP. Z O.O.",
                Location: "Warszawa",
                ExecutionDateLabel: "27.05.2026",
                GeneratedAtUtc: new DateTimeOffset(2026, 5, 27, 10, 0, 0, TimeSpan.Zero)),
            Branding: new ModernizationProtocolPdfBranding(
                CompanyName: "EXAMPLE POLSKA SP. Z O.O.",
                LogoDataUrl: null),
            ActivityDescription: "Likwidacja",
            CatalogItems:
            [
                new ModernizationProtocolPdfCatalogItem(
                    Name: "Roller grill",
                    Marker: ModernizationProtocolMarker.PerformedOnSite,
                    Quantity: null),
                new ModernizationProtocolPdfCatalogItem(
                    Name: "Mikrofalówka",
                    Marker: ModernizationProtocolMarker.NotOnSite,
                    Quantity: null),
                new ModernizationProtocolPdfCatalogItem(
                    Name: "Piec <script>alert(1)</script>",
                    Marker: ModernizationProtocolMarker.NotPerformed,
                    Quantity: null),
            ],
            AdditionalInformation: "Powód anulowania <b>niebezpieczny</b>.");

        var html = renderer.Render(document);

        Assert.Contains("V</span> Zabrano", html, StringComparison.Ordinal);
        Assert.Contains("marker-not-performed\">—</span> Nie wykonano", html, StringComparison.Ordinal);
        Assert.Contains("Piec &lt;script&gt;alert(1)&lt;/script&gt;", html, StringComparison.Ordinal);
        Assert.Contains("&lt;b&gt;niebezpieczny&lt;/b&gt;.", html, StringComparison.Ordinal);
        Assert.DoesNotContain("<script>alert(1)</script>", html, StringComparison.Ordinal);
        Assert.DoesNotContain("<b>niebezpieczny</b>", html, StringComparison.Ordinal);
        Assert.DoesNotContain("Wykonano bez transportu", html, StringComparison.Ordinal);
        Assert.DoesNotContain("cancelled-list", html, StringComparison.Ordinal);
        Assert.DoesNotContain("cancelled-list-label", html, StringComparison.Ordinal);
        Assert.DoesNotContain("Obiektów których nie było na sklepie", html, StringComparison.Ordinal);
    }
}
