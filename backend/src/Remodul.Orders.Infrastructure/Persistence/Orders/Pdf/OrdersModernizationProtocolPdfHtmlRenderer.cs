using System.Net;
using System.Text;
using Remodul.Orders.Application.UseCases.Documents.ModernizationProtocolPdf;

namespace Remodul.Orders.Infrastructure.Persistence;

// Renders ModernizationProtocolPdfDocument into HTML matching the
// paper Example modernization protocol: title + metadata frame +
// "Opis czynności" checkboxes + 24-cell 3-column device grid with
// markers + additional info + signature lines + marker legend.
//
// Monochromatic, business-corporate tone — subtle grey borders, no
// loud colors. Markers are pill badges sized 18×18px placed to the
// LEFT of the device name (mirrors how the paper protocol has its
// marker column on the left).
public sealed class OrdersModernizationProtocolPdfHtmlRenderer
{
    private static readonly TimeZoneInfo WarsawTimeZone = ResolveWarsawTimeZone();

    public string Render(ModernizationProtocolPdfDocument document)
    {
        ArgumentNullException.ThrowIfNull(document);

        var builder = new StringBuilder();
        builder.AppendLine("<!doctype html>");
        builder.AppendLine("<html lang=\"pl\">");
        builder.AppendLine("<head>");
        builder.AppendLine("  <meta charset=\"utf-8\" />");
        builder.AppendLine("  <meta name=\"viewport\" content=\"width=device-width, initial-scale=1\" />");
        builder.AppendLine($"  <title>{Encode($"Protokół Example demontaż {document.Metadata.OrderNumber}")}</title>");
        builder.AppendLine("  <style>");
        builder.AppendLine(BuildStyles());
        builder.AppendLine("  </style>");
        builder.AppendLine("</head>");
        builder.AppendLine("<body>");
        builder.AppendLine("  <main class=\"sheet\">");

        RenderHeader(builder, document);
        RenderMetadataFrame(builder, document);
        RenderActivityFrame(builder, document);
        RenderDeviceGrid(builder, document);
        RenderAdditionalInfoFrame(builder, document);
        RenderSignatureBlock(builder);
        RenderLegend(builder);

        builder.AppendLine("    <footer class=\"sheet-footer\">");
        builder.AppendLine($"      <span>{Encode(document.Metadata.ContractorCompanyName)}</span>");
        var generatedAtLocal = TimeZoneInfo.ConvertTime(document.Metadata.GeneratedAtUtc, WarsawTimeZone);
        builder.AppendLine($"      <span>Wygenerowano {generatedAtLocal:dd.MM.yyyy HH:mm}</span>");
        builder.AppendLine("    </footer>");

        builder.AppendLine("  </main>");
        builder.AppendLine("  <script>window.__pdfReady = true;</script>");
        builder.AppendLine("</body>");
        builder.AppendLine("</html>");
        return builder.ToString();
    }

    private static void RenderHeader(StringBuilder builder, ModernizationProtocolPdfDocument doc)
    {
        // Single-line compact header: title left, brand logo right.
        // The contractor's branding image is expected to carry any
        // tagline baked into the artwork, so there is no separate
        // textual tagline slot.
        builder.AppendLine("    <header class=\"sheet-header\">");
        builder.AppendLine("      <h1>Protokół modernizacji</h1>");
        builder.AppendLine("      <div class=\"brand-block\">");
        if (!string.IsNullOrWhiteSpace(doc.Branding.LogoDataUrl))
            builder.AppendLine($"        <img class=\"brand-logo\" src=\"{EncodeAttribute(doc.Branding.LogoDataUrl!)}\" alt=\"{EncodeAttribute(doc.Branding.CompanyName)}\" />");
        else
            builder.AppendLine($"        <span class=\"brand-logo-placeholder\">{Encode(doc.Branding.CompanyName)}</span>");
        builder.AppendLine("      </div>");
        builder.AppendLine("    </header>");
    }

    private static void RenderMetadataFrame(StringBuilder builder, ModernizationProtocolPdfDocument doc)
    {
        builder.AppendLine("    <section class=\"frame metadata-frame\">");
        builder.AppendLine("      <div class=\"metadata-cell\">");
        builder.AppendLine("        <div class=\"metadata-label\">Data wykonania zlecenia</div>");
        builder.AppendLine($"        <div class=\"metadata-value\">{Encode(doc.Metadata.ExecutionDateLabel)}</div>");
        builder.AppendLine("      </div>");
        builder.AppendLine("      <div class=\"metadata-cell\">");
        builder.AppendLine("        <div class=\"metadata-label\">Adres</div>");
        builder.AppendLine($"        <div class=\"metadata-value\">{Encode(doc.Metadata.Location)}</div>");
        builder.AppendLine("      </div>");
        builder.AppendLine("      <div class=\"metadata-cell metadata-cell-wide\">");
        builder.AppendLine("        <div class=\"metadata-label\">Prowadzący budowę</div>");
        builder.AppendLine($"        <div class=\"metadata-value strong\">{Encode(doc.Metadata.ContractorCompanyName)}</div>");
        builder.AppendLine("      </div>");
        builder.AppendLine("    </section>");
    }

    private static void RenderActivityFrame(StringBuilder builder, ModernizationProtocolPdfDocument doc)
    {
        var liquidation = string.Equals(doc.ActivityDescription, "Likwidacja", StringComparison.OrdinalIgnoreCase);
        var remodeling = string.Equals(doc.ActivityDescription, "Remodeling", StringComparison.OrdinalIgnoreCase);
        builder.AppendLine("    <section class=\"frame activity-frame\">");
        builder.AppendLine("      <div class=\"frame-title\">Opis czynności</div>");
        builder.AppendLine("      <div class=\"activity-checkboxes\">");
        builder.AppendLine($"        <span class=\"checkbox {(liquidation ? "checkbox-checked" : "")}\">{(liquidation ? "■" : "□")}</span> Likwidacja");
        builder.AppendLine($"        <span class=\"checkbox {(remodeling ? "checkbox-checked" : "")}\">{(remodeling ? "■" : "□")}</span> Remodeling");
        builder.AppendLine("      </div>");
        builder.AppendLine("    </section>");
    }

    private static void RenderDeviceGrid(StringBuilder builder, ModernizationProtocolPdfDocument doc)
    {
        builder.AppendLine("    <section class=\"frame device-frame\">");
        builder.AppendLine("      <div class=\"frame-title\">Urządzenia</div>");
        builder.AppendLine("      <div class=\"device-grid\">");

        var items = doc.CatalogItems;
        const int rowsPerColumn = 10;
        for (var columnIndex = 0; columnIndex < 3; columnIndex++)
        {
            builder.AppendLine("        <div class=\"device-column\">");
            for (var rowIndex = 0; rowIndex < rowsPerColumn; rowIndex++)
            {
                var globalIndex = columnIndex * rowsPerColumn + rowIndex;
                if (globalIndex >= items.Count)
                {
                    builder.AppendLine("          <div class=\"device-cell device-cell-empty\"></div>");
                    continue;
                }

                var item = items[globalIndex];
                var rowClass = item.Marker is ModernizationProtocolMarker.NotOnSite or ModernizationProtocolMarker.NotPerformed
                    ? "device-cell device-cell-strike"
                    : "device-cell";
                builder.AppendLine($"          <div class=\"{rowClass}\">");
                builder.AppendLine($"            <span class=\"marker {MarkerClass(item.Marker)}\">{MarkerGlyph(item.Marker)}{(item.Quantity.HasValue ? $"<sup>{item.Quantity}</sup>" : string.Empty)}</span>");
                builder.AppendLine($"            <span class=\"device-name\">{Encode(item.Name)}</span>");
                builder.AppendLine("          </div>");
            }
            builder.AppendLine("        </div>");
        }

        builder.AppendLine("      </div>");
        builder.AppendLine("    </section>");
    }

    private static void RenderAdditionalInfoFrame(StringBuilder builder, ModernizationProtocolPdfDocument doc)
    {
        builder.AppendLine("    <section class=\"frame additional-frame\">");
        builder.AppendLine("      <div class=\"frame-title\">Informacje dodatkowe</div>");
        var content = string.IsNullOrWhiteSpace(doc.AdditionalInformation) ? "—" : doc.AdditionalInformation;
        // Auto-shrink: long content (≥300 chars) drops to 8.5pt to
        // protect the single-page budget without truncating.
        var textClass = content.Length >= 300 ? "additional-text additional-text-long" : "additional-text";
        var encodedContent = Encode(content).Replace("\n", "<br>", StringComparison.Ordinal);
        builder.AppendLine($"      <p class=\"{textClass}\">{encodedContent}</p>");

        builder.AppendLine("    </section>");
    }

    private static void RenderSignatureBlock(StringBuilder builder)
    {
        builder.AppendLine("    <section class=\"signature-block\">");
        builder.AppendLine("      <div class=\"signature-cell\">");
        builder.AppendLine("        <div class=\"signature-line\"></div>");
        builder.AppendLine("        <div class=\"signature-label\">Podpis Partnera</div>");
        builder.AppendLine("      </div>");
        builder.AppendLine("      <div class=\"signature-cell\">");
        builder.AppendLine("        <div class=\"signature-line\"></div>");
        builder.AppendLine("        <div class=\"signature-label\">Podpis wykonawcy zlecenia</div>");
        builder.AppendLine("      </div>");
        builder.AppendLine("    </section>");
    }

    private static void RenderLegend(StringBuilder builder)
    {
        // Single-row inline legend — sits right under the signature
        // block so the bottom edge of the sheet is one compact strip.
        builder.AppendLine("    <section class=\"legend\">");
        builder.AppendLine("      <span class=\"legend-item\"><span class=\"marker marker-stays\">Z</span> Zostaje na sklepie</span>");
        builder.AppendLine("      <span class=\"legend-sep\">·</span>");
        builder.AppendLine("      <span class=\"legend-item\"><span class=\"marker marker-transport\">t</span> Wywóz na magazyn + liczba szt.</span>");
        builder.AppendLine("      <span class=\"legend-sep\">·</span>");
        builder.AppendLine("      <span class=\"legend-item\"><span class=\"marker marker-performed\">V</span> Zabrano</span>");
        builder.AppendLine("      <span class=\"legend-sep\">·</span>");
        builder.AppendLine("      <span class=\"legend-item\"><span class=\"marker marker-missing\">X</span> Brak na sklepie</span>");
        builder.AppendLine("      <span class=\"legend-sep\">·</span>");
        builder.AppendLine("      <span class=\"legend-item\"><span class=\"marker marker-not-performed\">—</span> Nie wykonano</span>");
        builder.AppendLine("    </section>");
    }

    private static string MarkerClass(ModernizationProtocolMarker marker)
        => marker switch
        {
            ModernizationProtocolMarker.Stays => "marker-stays",
            ModernizationProtocolMarker.TransportToWarehouse => "marker-transport",
            ModernizationProtocolMarker.PerformedOnSite => "marker-performed",
            ModernizationProtocolMarker.NotOnSite => "marker-missing",
            ModernizationProtocolMarker.NotPerformed => "marker-not-performed",
            _ => "marker-stays",
        };

    private static string MarkerGlyph(ModernizationProtocolMarker marker)
        => marker switch
        {
            ModernizationProtocolMarker.Stays => "Z",
            ModernizationProtocolMarker.TransportToWarehouse => "t",
            ModernizationProtocolMarker.PerformedOnSite => "V",
            ModernizationProtocolMarker.NotOnSite => "X",
            ModernizationProtocolMarker.NotPerformed => "—",
            _ => "Z",
        };

    private static string BuildStyles()
        => LatoFontAssets.FontFaceCss + """
            /* A4 portrait, tight (but print-safe) margins so the whole
               protocol fits on a single page even with long additional
               notes + a healthy cancelled-objects list. */
            @page { size: A4 portrait; margin: 10mm; }
            * { box-sizing: border-box; }
            html, body { margin: 0; padding: 0; font-family: Lato, system-ui, -apple-system, 'Segoe UI', sans-serif; color: #1f2937; font-size: 9.5pt; line-height: 1.3; }
            body { background: #ffffff; }
            /* Total available height: 297mm - 2 × 10mm = 277mm.
               Sheet fills it as a flex column so the additional-info
               section can grow / shrink against the leftover budget. */
            .sheet { display: flex; flex-direction: column; gap: 3mm; min-height: 277mm; }

            .sheet-header { display: flex; justify-content: space-between; align-items: center; padding-bottom: 2mm; border-bottom: 1px solid #d1d5db; }
            .sheet-header h1 { margin: 0; font-size: 13pt; font-weight: 700; letter-spacing: 0.02em; color: #111827; }
            .brand-block { display: flex; align-items: center; gap: 3mm; }
            .brand-logo { display: inline-block; max-height: 16mm; max-width: 55mm; height: auto; width: auto; }
            .brand-logo-placeholder { font-size: 11pt; font-weight: 800; letter-spacing: 0.06em; color: #111827; display: inline-block; padding: 0.5mm 1.5mm; border: 1.5px solid #111827; }

            .frame { border: 1px solid #d1d5db; padding: 2mm 3mm; }
            .frame-title { text-align: center; font-size: 9pt; font-weight: 700; color: #111827; margin-bottom: 1mm; letter-spacing: 0.04em; text-transform: uppercase; }

            .metadata-frame { display: grid; grid-template-columns: 1fr 1fr 1.4fr; gap: 3mm; padding: 2mm 3mm; }
            .metadata-cell { display: flex; flex-direction: column; gap: 0.5mm; }
            .metadata-cell-wide { border-left: 1px solid #e5e7eb; padding-left: 3mm; }
            .metadata-label { font-size: 7.5pt; text-transform: uppercase; letter-spacing: 0.08em; color: #6b7280; }
            .metadata-value { font-size: 9.5pt; color: #111827; border-bottom: 1px solid #9ca3af; padding-bottom: 0.5mm; min-height: 4mm; }
            .metadata-value.strong { font-weight: 700; border-bottom: none; }

            .activity-frame { padding: 1.5mm 3mm; }
            .activity-frame .activity-checkboxes { display: flex; justify-content: center; gap: 12mm; font-size: 10pt; }
            .checkbox { display: inline-block; width: 4mm; text-align: center; font-size: 11pt; line-height: 1; color: #111827; }

            .device-frame { padding: 1.5mm 3mm 0; }
            .device-grid { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 0; border-top: 1px solid #d1d5db; border-left: 1px solid #d1d5db; }
            .device-column { display: flex; flex-direction: column; }
            .device-cell { display: grid; grid-template-columns: 6.5mm 1fr; align-items: center; gap: 1.5mm; padding: 0.8mm 1.5mm; border-right: 1px solid #d1d5db; border-bottom: 1px solid #d1d5db; min-height: 5mm; }
            .device-cell-empty { border-right: 1px solid #d1d5db; border-bottom: 1px solid #d1d5db; min-height: 5mm; }
            .device-cell-strike .device-name { text-decoration: line-through; color: #6b7280; }
            .device-name { font-size: 9pt; color: #111827; }

            .marker { display: inline-flex; align-items: center; justify-content: center; min-width: 5mm; height: 4mm; padding: 0 0.8mm; border-radius: 0.8mm; font-size: 8pt; font-weight: 700; line-height: 1; }
            .marker sup { font-size: 6.5pt; font-weight: 600; margin-left: 0.3mm; }
            .marker-stays      { background: #f3f4f6; color: #6b7280; border: 1px solid #d1d5db; }
            .marker-transport  { background: #1f2937; color: #ffffff; border: 1px solid #111827; }
            .marker-performed  { background: #ffffff; color: #111827; border: 1.5px solid #111827; }
            .marker-missing    { background: #ffffff; color: #6b7280; border: 1px dashed #9ca3af; }
            .marker-not-performed { background: #ffffff; color: #374151; border: 1px dashed #6b7280; }

            /* Adaptive notes section. min-height keeps the paper feel
               when content is short; flex:1 lets it consume the
               remaining single-page budget when content is long; the
               nested .additional-text scales between 9.5pt and 8.5pt
               via @container-style fallback (here: handled implicitly
               by overflow rules — caller can pass long content and
               it stays inside the frame). */
            .additional-frame { flex: 1 1 auto; display: flex; flex-direction: column; padding: 1.5mm 3mm; min-height: 28mm; }
            .additional-frame .additional-text { margin: 0 0 1.5mm; font-size: 9pt; color: #1f2937; line-height: 1.35; flex: 1 1 auto; }
            .additional-frame .additional-text-long { font-size: 8.5pt; line-height: 1.3; }

            .signature-block { display: grid; grid-template-columns: 1fr 1fr; gap: 6mm; margin-top: 2mm; }
            .signature-cell { display: flex; flex-direction: column; }
            .signature-line { border-top: 1px solid #6b7280; height: 12mm; }
            .signature-label { margin-top: 0.5mm; font-size: 8pt; color: #6b7280; text-align: center; }

            .legend { display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 0 2.5mm; margin-top: 1.5mm; padding-top: 1.5mm; border-top: 1px dashed #d1d5db; font-size: 8pt; color: #374151; }
            .legend-item { display: inline-flex; align-items: center; gap: 1.2mm; }
            .legend-item .marker { font-size: 7.5pt; height: 3.5mm; min-width: 4.5mm; }
            .legend-sep { color: #9ca3af; }

            .sheet-footer { display: flex; justify-content: space-between; margin-top: 1mm; font-size: 7pt; color: #9ca3af; }
            """;

    private static string Encode(string? value)
        => string.IsNullOrEmpty(value) ? string.Empty : WebUtility.HtmlEncode(value);

    private static string EncodeAttribute(string value)
        => WebUtility.HtmlEncode(value).Replace("\"", "&quot;", StringComparison.Ordinal);

    private static TimeZoneInfo ResolveWarsawTimeZone()
    {
        try
        {
            return TimeZoneInfo.FindSystemTimeZoneById("Europe/Warsaw");
        }
        catch (TimeZoneNotFoundException)
        {
            return TimeZoneInfo.FindSystemTimeZoneById("Central European Standard Time");
        }
    }
}
