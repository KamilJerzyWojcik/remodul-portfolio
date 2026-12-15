using System.Net;
using System.Text;
using Remodul.Orders.Application.UseCases.Documents.WorkDocumentationPdf;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class OrdersWorkDocumentationPdfHtmlRenderer
{
    public string Render(WorkDocumentationPdfLayoutDocument document)
    {
        ArgumentNullException.ThrowIfNull(document);

        var builder = new StringBuilder();
        builder.AppendLine("<!doctype html>");
        builder.AppendLine("<html lang=\"pl\">");
        builder.AppendLine("<head>");
        builder.AppendLine("  <meta charset=\"utf-8\" />");
        builder.AppendLine("  <meta name=\"viewport\" content=\"width=device-width, initial-scale=1\" />");
        builder.AppendLine($"  <title>{Encode($"Dokumentacja prac wykonania prac {document.Source.Metadata.OrderNumber}")}</title>");
        builder.AppendLine("  <style>");
        builder.AppendLine(BuildStyles());
        builder.AppendLine("  </style>");
        builder.AppendLine("</head>");
        builder.AppendLine("<body>");
        builder.AppendLine("  <div class=\"document\">");

        foreach (var page in document.Pages)
            builder.Append(RenderPage(page, document.Source));

        builder.AppendLine("  </div>");
        builder.AppendLine("  <script>window.__pdfReady = true;</script>");
        builder.AppendLine("</body>");
        builder.AppendLine("</html>");
        return builder.ToString();
    }

    private static string RenderPage(WorkDocumentationPdfPage page, WorkDocumentationPdfDocument source)
    {
        var builder = new StringBuilder();
        builder.AppendLine("    <section class=\"sheet\">");
        builder.AppendLine($"      <div class=\"sheet-shell kind-{page.Kind.ToString().ToLowerInvariant()}\">");

        if (source.Branding.DraftBadgeText is not null)
            builder.AppendLine($"        <div class=\"draft-badge\">{Encode(source.Branding.DraftBadgeText)}</div>");

        builder.Append(RenderPageHeader(page, source));

        builder.AppendLine("        <main class=\"page-content\">");
        if (page.Kind == WorkDocumentationPdfPageKind.Cover)
        {
            builder.Append(RenderCover(page, source));
        }
        else
        {
            builder.Append(RenderSectionIntro(page));

            if (!string.IsNullOrWhiteSpace(page.EmptyNote))
            {
                builder.Append(RenderEmptyState(page.EmptyNote!));
            }
            else if (page.PhotoGroups.Count > 0)
            {
                foreach (var group in page.PhotoGroups)
                    builder.Append(RenderPhotoGroup(group, page.Kind));
            }
            else if (page.DuringBlocks.Count > 0)
            {
                builder.AppendLine("          <div class=\"during-grid\">");
                foreach (var block in page.DuringBlocks)
                    builder.Append(RenderDuringBlock(block));
                builder.AppendLine("          </div>");
            }
            else if (page.DisposalItems.Count > 0)
            {
                builder.Append(RenderDisposalList(page.DisposalItems));
            }

            if (!string.IsNullOrWhiteSpace(page.ClosingNote))
                builder.Append(RenderClosingNote(page.ClosingNote!));
        }

        builder.AppendLine("        </main>");
        builder.AppendLine("        <footer class=\"page-footer\">");
        builder.AppendLine($"          <span>{Encode(source.Metadata.ContractorCompanyName)}</span>");
        builder.AppendLine($"          <span>{Encode(source.Metadata.IsDraft ? "Dokument roboczy do weryfikacji" : "Dokument gotowy do przekazania klientowi")}</span>");
        builder.AppendLine("        </footer>");
        builder.AppendLine("      </div>");
        builder.AppendLine("    </section>");
        return builder.ToString();
    }

    private static string RenderPageHeader(WorkDocumentationPdfPage page, WorkDocumentationPdfDocument source)
    {
        var builder = new StringBuilder();

        if (page.Kind == WorkDocumentationPdfPageKind.Cover)
        {
            builder.AppendLine("        <header class=\"page-header cover-header\">");
            builder.Append(RenderBranding(source.Branding));
            builder.AppendLine("          <div class=\"cover-client-meta\">");
            builder.AppendLine("            <span class=\"eyebrow\">Klient</span>");
            builder.AppendLine($"            <strong>{Encode(source.Metadata.ClientCompanyName)}</strong>");
            builder.AppendLine("          </div>");
            builder.AppendLine("        </header>");
            return builder.ToString();
        }

        builder.AppendLine("        <header class=\"page-header section-header\">");
        builder.AppendLine("          <div class=\"section-header-main\">");
        builder.Append(RenderBranding(source.Branding));
        builder.AppendLine("            <div class=\"meta-stack\">");
        builder.AppendLine($"              <div class=\"eyebrow\">{Encode(source.Metadata.ClientCompanyName)}</div>");
        builder.AppendLine($"              <h1>{Encode(page.Title)}</h1>");
        builder.AppendLine("            </div>");
        builder.AppendLine("          </div>");
        builder.AppendLine("          <dl class=\"document-meta\">");
        builder.AppendLine($"            <div><dt>Zamowienie</dt><dd>{Encode(source.Metadata.OrderNumber)}</dd></div>");
        builder.AppendLine($"            <div><dt>Lokalizacja</dt><dd>{Encode(source.Metadata.Location)}</dd></div>");
        builder.AppendLine($"            <div><dt>Data prac</dt><dd>{Encode(source.Metadata.ExecutionDateLabel)}</dd></div>");
        builder.AppendLine($"            <div><dt>Strona</dt><dd>{page.PageNumber}/{page.TotalPages}</dd></div>");
        builder.AppendLine("          </dl>");
        builder.AppendLine("        </header>");
        return builder.ToString();
    }

    private static string RenderBranding(WorkDocumentationPdfBranding branding)
    {
        var builder = new StringBuilder();
        builder.AppendLine("          <div class=\"brand-lockup\">");
        builder.AppendLine("            <div class=\"brand-mark\">");
        if (!string.IsNullOrWhiteSpace(branding.LogoDataUrl))
        {
            builder.AppendLine($"              <img class=\"brand-logo\" src=\"{EncodeAttribute(branding.LogoDataUrl!)}\" alt=\"Logo wykonawcy\" />");
        }
        else
        {
            builder.AppendLine($"              <div class=\"brand-fallback\">{Encode(branding.WatermarkText)}</div>");
        }

        builder.AppendLine("            </div>");
        builder.AppendLine("            <div class=\"brand-copy\">");
        builder.AppendLine("              <span class=\"eyebrow\">Partner wykonawczy</span>");
        builder.AppendLine($"              <strong>{Encode(branding.CompanyName)}</strong>");
        builder.AppendLine("            </div>");
        builder.AppendLine("          </div>");
        return builder.ToString();
    }

    private static string RenderCover(WorkDocumentationPdfPage page, WorkDocumentationPdfDocument source)
    {
        var builder = new StringBuilder();
        builder.AppendLine("          <div class=\"cover-hero\">");
        builder.AppendLine("            <div class=\"cover-copy\">");
        builder.AppendLine($"              <span class=\"eyebrow\">{Encode(page.Subtitle ?? "Dokument odbiorowy dla klienta")}</span>");
        builder.AppendLine($"              <h1>{Encode(page.Title)}</h1>");
        builder.AppendLine("              <p class=\"cover-lead\">Dokument pokazuje stan wyjsciowy, przebieg demontazu i efekt koncowy po zakonczeniu prac.</p>");
        builder.AppendLine("            </div>");
        builder.AppendLine("            <div class=\"cover-summary\">");
        builder.AppendLine($"              <div><span>Klient</span><strong>{Encode(source.Metadata.ClientCompanyName)}</strong></div>");
        builder.AppendLine($"              <div><span>Wykonawca</span><strong>{Encode(source.Metadata.ContractorCompanyName)}</strong></div>");
        builder.AppendLine($"              <div><span>Lokalizacja</span><strong>{Encode(source.Metadata.Location)}</strong></div>");
        builder.AppendLine($"              <div><span>Data wykonania</span><strong>{Encode(source.Metadata.ExecutionDateLabel)}</strong></div>");
        builder.AppendLine($"              <div><span>Numer zamowienia</span><strong>{Encode(source.Metadata.OrderNumber)}</strong></div>");
        builder.AppendLine("            </div>");
        builder.AppendLine("          </div>");

        if (page.SummaryTiles.Count > 0)
        {
            builder.AppendLine("          <div class=\"cover-trust-grid\">");
            foreach (var tile in page.SummaryTiles)
            {
                builder.AppendLine("            <article class=\"trust-tile\">");
                builder.AppendLine($"              <h2>{Encode(tile.Title)}</h2>");
                builder.AppendLine($"              <p>{Encode(tile.Description)}</p>");
                builder.AppendLine("            </article>");
            }
            builder.AppendLine("          </div>");
        }

        builder.AppendLine("          <div class=\"cover-journey\">");
        builder.AppendLine("            <article><h3>Przed</h3><p>Stan wyjsciowy pokazuje punkt startowy przed wejsciem ekipy.</p></article>");
        builder.AppendLine("            <article><h3>W trakcie</h3><p>Obiekty sa udokumentowane w toku demontazu, z naciskiem na czytelnosc fotograficzna.</p></article>");
        builder.AppendLine("            <article><h3>Po</h3><p>Finalne kadry pokazuja efekt koncowy i uporzadkowany stan miejsca po pracach.</p></article>");
        builder.AppendLine("          </div>");
        return builder.ToString();
    }

    private static string RenderSectionIntro(WorkDocumentationPdfPage page)
    {
        if (string.IsNullOrWhiteSpace(page.Subtitle))
            return string.Empty;

        return
            "          <div class=\"section-intro\">\n" +
            $"            <p>{Encode(page.Subtitle!)}</p>\n" +
            "          </div>\n";
    }

    private static string RenderEmptyState(string emptyNote)
    {
        var builder = new StringBuilder();
        builder.AppendLine("          <div class=\"empty-state\">");
        builder.AppendLine("            <span>Brak materialu</span>");
        builder.AppendLine($"            <strong>{Encode(emptyNote)}</strong>");
        builder.AppendLine("          </div>");
        return builder.ToString();
    }

    private static string RenderPhotoGroup(WorkDocumentationPdfPhotoGroup group, WorkDocumentationPdfPageKind kind)
    {
        var layoutClass = group.Variant switch
        {
            WorkDocumentationPdfPhotoLayoutVariant.PhotoHero => "hero",
            WorkDocumentationPdfPhotoLayoutVariant.PhotoGrid2 => "grid-2",
            _ => "grid-4",
        };
        var kindClass = kind == WorkDocumentationPdfPageKind.AfterSection ? "after-emphasis" : "standard-emphasis";

        var builder = new StringBuilder();
        builder.AppendLine($"          <div class=\"photo-group {layoutClass} {kindClass}\">");
        foreach (var photo in group.Photos)
            builder.Append(RenderPhotoCard(photo));
        builder.AppendLine("          </div>");
        return builder.ToString();
    }

    private static string RenderDuringBlock(WorkDocumentationPdfDuringBlock block)
        => block.Variant switch
        {
            WorkDocumentationPdfDuringBlockVariant.Compact => RenderCompactDuringBlock(block),
            WorkDocumentationPdfDuringBlockVariant.Showcase => RenderShowcaseDuringBlock(block),
            _ => RenderContinuationDuringBlock(block),
        };

    private static string RenderCompactDuringBlock(WorkDocumentationPdfDuringBlock block)
    {
        var builder = new StringBuilder();
        builder.AppendLine($"            <article class=\"during-block variant-{block.Variant.ToString().ToLowerInvariant()}\">");
        builder.Append(RenderDuringHead(block));
        builder.AppendLine("              <div class=\"shot-grid\">");
        foreach (var shot in block.Shots)
            builder.Append(RenderShotCard(shot, compactMeta: true));
        builder.AppendLine("              </div>");
        builder.AppendLine("            </article>");
        return builder.ToString();
    }

    private static string RenderShowcaseDuringBlock(WorkDocumentationPdfDuringBlock block)
    {
        var builder = new StringBuilder();
        var primaryShot = ResolvePrimaryShot(block.Shots);
        var secondaryShots = block.Shots.Where(shot => shot != primaryShot).ToList();

        builder.AppendLine("            <article class=\"during-block variant-showcase\">");
        builder.Append(RenderDuringHead(block));
        builder.AppendLine("              <div class=\"showcase-stage\">");
        builder.AppendLine("                <div class=\"showcase-primary\">");
        builder.Append(RenderShotCard(primaryShot, compactMeta: false));
        builder.AppendLine("                </div>");
        builder.AppendLine("                <div class=\"showcase-secondary\">");
        foreach (var shot in secondaryShots)
            builder.Append(RenderShotCard(shot, compactMeta: true));
        builder.AppendLine("                </div>");
        builder.AppendLine("              </div>");

        if (block.ExtraPhotos.Count > 0)
        {
            builder.AppendLine("              <div class=\"showcase-extra-grid\">");
            foreach (var photo in block.ExtraPhotos)
                builder.Append(RenderPhotoCard(photo));
            builder.AppendLine("              </div>");
        }

        builder.AppendLine("            </article>");
        return builder.ToString();
    }

    private static string RenderContinuationDuringBlock(WorkDocumentationPdfDuringBlock block)
    {
        var builder = new StringBuilder();
        builder.AppendLine("            <article class=\"during-block variant-continuation\">");
        builder.Append(RenderDuringHead(block));
        builder.AppendLine("              <div class=\"continuation-gallery\">");
        foreach (var photo in block.ExtraPhotos)
            builder.Append(RenderPhotoCard(photo));
        builder.AppendLine("              </div>");
        builder.AppendLine("            </article>");
        return builder.ToString();
    }

    private static string RenderDuringHead(WorkDocumentationPdfDuringBlock block)
    {
        var builder = new StringBuilder();
        builder.AppendLine("              <div class=\"during-head\">");
        builder.AppendLine($"                <h2>{Encode(block.Title)}</h2>");
        if (!string.IsNullOrWhiteSpace(block.Subtitle))
            builder.AppendLine($"                <p>{Encode(block.Subtitle!)}</p>");
        builder.AppendLine("              </div>");
        return builder.ToString();
    }

    private static WorkDocumentationPdfDuringShot ResolvePrimaryShot(IReadOnlyList<WorkDocumentationPdfDuringShot> shots)
        => shots.FirstOrDefault(shot => shot.Photo is not null) ?? shots[0];

    private static string RenderShotCard(WorkDocumentationPdfDuringShot shot, bool compactMeta)
    {
        var builder = new StringBuilder();
        builder.AppendLine("                <div class=\"shot-card\">");
        builder.AppendLine($"                  <span class=\"shot-label\">{Encode(shot.SlotLabel)}</span>");
        if (shot.Photo is null)
        {
            builder.AppendLine("                  <div class=\"photo-shell placeholder\"><span>Brak ujecia</span></div>");
        }
        else
        {
            builder.Append(RenderPhotoShell(shot.Photo));
            builder.AppendLine($"                  <div class=\"photo-meta{(compactMeta ? " compact" : string.Empty)}\">");
            if (TryBuildTagsLine(shot.Photo) is { } tagsLine)
                builder.AppendLine($"                    <strong class=\"photo-tags\">{Encode(tagsLine)}</strong>");
            builder.AppendLine($"                    <span>{Encode(shot.Photo.TimestampLabel)}</span>");
            builder.AppendLine("                  </div>");
        }

        builder.AppendLine("                </div>");
        return builder.ToString();
    }

    private static string RenderPhotoCard(WorkDocumentationPdfPhoto photo)
    {
        var builder = new StringBuilder();
        builder.AppendLine("            <article class=\"photo-card\">");
        builder.Append(RenderPhotoShell(photo));
        builder.AppendLine("              <div class=\"photo-meta\">");
        if (TryBuildTagsLine(photo) is { } tagsLine)
            builder.AppendLine($"                <strong class=\"photo-tags\">{Encode(tagsLine)}</strong>");
        builder.AppendLine($"                <span>{Encode(photo.TimestampLabel)}</span>");
        builder.AppendLine("              </div>");
        builder.AppendLine("            </article>");
        return builder.ToString();
    }

    private static string RenderPhotoShell(WorkDocumentationPdfPhoto photo)
    {
        if (string.IsNullOrWhiteSpace(photo.DataUrl))
            return "              <div class=\"photo-shell placeholder\"><span>Zdjecie niedostepne</span></div>\n";

        return
            $"              <div class=\"photo-shell\"><img src=\"{EncodeAttribute(photo.DataUrl)}\" alt=\"{EncodeAttribute(BuildPhotoAlt(photo))}\" /></div>\n";
    }

    private static string BuildPhotoAlt(WorkDocumentationPdfPhoto photo)
        => TryBuildTagsLine(photo) ?? "Zdjecie";

    private static string? TryBuildTagsLine(WorkDocumentationPdfPhoto photo)
    {
        if (photo.Tags.Count == 0)
            return null;

        return string.Join(" • ", photo.Tags.Where(tag => !string.IsNullOrWhiteSpace(tag)));
    }

    private static string RenderClosingNote(string closingNote)
    {
        var builder = new StringBuilder();
        builder.AppendLine("          <div class=\"closing-note\">");
        builder.AppendLine("            <span class=\"eyebrow\">Podsumowanie</span>");
        builder.AppendLine($"            <p>{Encode(closingNote)}</p>");
        builder.AppendLine("          </div>");
        return builder.ToString();
    }

    private static string RenderDisposalList(IReadOnlyList<WorkDocumentationPdfDisposalItem> items)
    {
        var builder = new StringBuilder();
        builder.AppendLine("          <section class=\"disposal-section\">");
        builder.AppendLine("            <ul class=\"disposal-list\">");
        foreach (var item in items)
        {
            builder.Append("              <li class=\"disposal-item\"><span class=\"disposal-name\">");
            builder.Append(Encode(item.Name));
            builder.Append("</span><span class=\"disposal-quantity\">x ");
            builder.Append(item.Quantity);
            builder.AppendLine("</span></li>");
        }
        builder.AppendLine("            </ul>");
        builder.AppendLine("          </section>");
        return builder.ToString();
    }

    private static string BuildStyles()
        => LatoFontAssets.FontFaceCss + """
@page { size: A4; margin: 0; }
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
html, body { margin: 0; padding: 0; background: #e8e2d8; color: #16212a; font-family: Lato, system-ui, -apple-system, 'Segoe UI', sans-serif; }
.document { width: 210mm; margin: 0 auto; }
.sheet { width: 210mm; min-height: 297mm; page-break-after: always; break-after: page; }
.sheet:last-child { page-break-after: auto; break-after: auto; }
.sheet-shell {
  position: relative;
  min-height: 297mm;
  padding: 12mm 14mm 11mm;
  display: flex;
  flex-direction: column;
  gap: 5.5mm;
  background:
    radial-gradient(circle at top right, rgba(188, 158, 111, 0.2), transparent 24%),
    linear-gradient(180deg, #faf7f1 0%, #f3eee6 100%);
  overflow: hidden;
}
.sheet-shell::before {
  content: "";
  position: absolute;
  inset: 0;
  border: 1mm solid rgba(22, 33, 42, 0.08);
  pointer-events: none;
}
.page-header, .page-footer, .page-content { position: relative; z-index: 1; }
.page-header {
  display: flex;
  justify-content: space-between;
  gap: 8mm;
  align-items: flex-start;
}
.cover-header { align-items: center; padding-bottom: 2mm; }
.section-header { padding-bottom: 2mm; border-bottom: 0.3mm solid rgba(22, 33, 42, 0.08); }
.section-header-main { display: flex; align-items: flex-start; gap: 6mm; max-width: 118mm; min-width: 0; }
.brand-lockup { display: flex; align-items: center; gap: 4mm; max-width: 92mm; min-width: 0; }
.brand-mark {
  width: 36mm;
  height: 20mm;
  border-radius: 4mm;
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  padding: 1.6mm;
  background: #ffffff;
  border: 0.45mm solid rgba(22, 33, 42, 0.08);
}
.section-header .brand-mark { width: 32mm; height: 18mm; }
.brand-copy { display: grid; gap: 1mm; min-width: 0; }
.brand-copy strong { overflow-wrap: anywhere; line-height: 1.18; }
.brand-logo {
  display: block;
  width: auto;
  height: auto;
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
}
.brand-fallback {
  display: grid;
  place-items: center;
  width: 100%;
  height: 100%;
  border-radius: 3mm;
  background: linear-gradient(135deg, #173841, #2b4750);
  color: #f8f4ed;
  font-size: 6.8pt;
  letter-spacing: 0.1em;
  padding: 2mm;
  text-align: center;
  overflow-wrap: anywhere;
}
.eyebrow {
  display: inline-block;
  font-size: 7.4pt;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: #6d6c68;
}
.cover-client-meta {
  display: grid;
  gap: 1mm;
  justify-items: end;
  text-align: right;
}
.cover-client-meta strong { font-size: 11pt; line-height: 1.3; }
.meta-stack h1 { margin: 1.2mm 0 1.2mm; font-size: 19pt; line-height: 1.05; }
.meta-stack p { margin: 0; color: #4b5963; font-size: 9.3pt; line-height: 1.45; max-width: 82mm; }
.document-meta {
  margin: 0;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 2.4mm;
  min-width: 66mm;
}
.document-meta div {
  padding: 2.8mm 3mm;
  border-radius: 4mm;
  background: rgba(255,255,255,0.86);
  border: 0.35mm solid rgba(22, 33, 42, 0.06);
}
.document-meta dt {
  margin: 0 0 0.8mm;
  font-size: 6.8pt;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: #7a756c;
}
.document-meta dd {
  margin: 0;
  font-size: 9.4pt;
  font-weight: 600;
  line-height: 1.35;
  word-break: break-word;
}
.page-content { display: flex; flex-direction: column; gap: 4.6mm; flex: 1; }
.page-footer {
  display: flex;
  justify-content: space-between;
  gap: 6mm;
  padding-top: 3mm;
  border-top: 0.3mm solid rgba(22, 33, 42, 0.09);
  font-size: 8.2pt;
  color: #5d625d;
}
.draft-badge {
  position: absolute;
  top: 10mm;
  right: -18mm;
  transform: rotate(31deg);
  background: rgba(146, 55, 41, 0.92);
  color: #fff8f3;
  padding: 2.2mm 24mm;
  font-size: 10pt;
  font-weight: 700;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  z-index: 2;
}
.cover-hero {
  display: grid;
  grid-template-columns: 1.3fr 1fr;
  gap: 8mm;
  align-items: stretch;
  padding: 9.5mm;
  border-radius: 7mm;
  min-height: 104mm;
  background: linear-gradient(150deg, #112f39 0%, #1c404b 52%, #c39e69 190%);
  color: #faf6ef;
}
.cover-copy {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 6mm;
}
.cover-copy .eyebrow { color: rgba(250, 246, 239, 0.72); }
.cover-copy h1 { margin: 0; font-size: 31pt; line-height: 0.98; }
.cover-lead {
  margin: 0;
  max-width: 88mm;
  font-size: 11pt;
  line-height: 1.58;
  color: rgba(250, 246, 239, 0.92);
}
.cover-summary {
  display: grid;
  gap: 2.8mm;
  padding: 5.6mm;
  border-radius: 5.5mm;
  background: rgba(255,255,255,0.1);
  border: 0.35mm solid rgba(255,255,255,0.1);
}
.cover-summary div {
  padding: 3mm 3.2mm;
  border-radius: 4mm;
  background: rgba(255,255,255,0.08);
}
.cover-summary span {
  display: block;
  margin-bottom: 0.7mm;
  font-size: 7pt;
  letter-spacing: 0.15em;
  text-transform: uppercase;
  color: rgba(250, 246, 239, 0.74);
}
.cover-summary strong {
  display: block;
  font-size: 11.4pt;
  line-height: 1.34;
}
.cover-trust-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 4mm;
}
.trust-tile {
  padding: 5.2mm;
  border-radius: 5mm;
  background: rgba(255,255,255,0.8);
  border: 0.35mm solid rgba(22, 33, 42, 0.06);
}
.trust-tile h2 {
  margin: 0 0 1.8mm;
  font-size: 13.8pt;
  line-height: 1.16;
}
.trust-tile p {
  margin: 0;
  font-size: 9.2pt;
  line-height: 1.48;
  color: #526069;
}
.cover-journey {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 4mm;
}
.cover-journey article, .section-intro, .empty-state, .closing-note {
  padding: 4.8mm 5mm;
  border-radius: 5mm;
  background: rgba(255,255,255,0.82);
  border: 0.35mm solid rgba(22, 33, 42, 0.06);
}
.cover-journey h3 {
  margin: 0 0 1.6mm;
  font-size: 14.6pt;
  line-height: 1.1;
}
.cover-journey p, .section-intro p, .closing-note p, .empty-state strong {
  margin: 0;
  font-size: 9.5pt;
  line-height: 1.48;
  color: #4d5a63;
}
.section-intro p { max-width: 128mm; }
.empty-state {
  display: grid;
  place-items: center;
  min-height: 148mm;
  text-align: center;
  gap: 2mm;
}
.empty-state span {
  font-size: 7.2pt;
  text-transform: uppercase;
  letter-spacing: 0.18em;
  color: #8a7665;
}
.photo-group { display: grid; gap: 4mm; }
.photo-group.hero { grid-template-columns: 1fr; }
.photo-group.grid-2 { grid-template-columns: repeat(2, 1fr); }
.photo-group.grid-4 { grid-template-columns: repeat(2, 1fr); }
.photo-card { display: flex; flex-direction: column; gap: 2.3mm; min-height: 0; }
.photo-shell {
  position: relative;
  overflow: hidden;
  border-radius: 4.8mm;
  background: #d8d0c4;
  border: 0.35mm solid rgba(22, 33, 42, 0.08);
  aspect-ratio: 4 / 3;
}
.photo-group.hero .photo-shell { aspect-ratio: 4 / 2.42; }
.kind-aftersection .photo-group.grid-2 .photo-shell { aspect-ratio: 4 / 2.85; }
.photo-shell img { width: 100%; height: 100%; object-fit: cover; display: block; }
.photo-shell.placeholder {
  display: grid;
  place-items: center;
  color: #6d685f;
  font-size: 9.5pt;
  letter-spacing: 0.04em;
}
.photo-meta {
  display: flex;
  justify-content: space-between;
  gap: 4mm;
  align-items: baseline;
  font-size: 8.4pt;
  color: #556068;
}
.photo-meta strong {
  font-size: 9.7pt;
  color: #1a232a;
  line-height: 1.3;
}
.photo-meta.compact {
  flex-direction: column;
  align-items: flex-start;
  gap: 0.8mm;
}
.during-grid { display: grid; gap: 4mm; }
.during-block {
  display: flex;
  flex-direction: column;
  gap: 3.4mm;
  padding: 4.8mm;
  border-radius: 5.3mm;
  background: rgba(255,255,255,0.82);
  border: 0.35mm solid rgba(22, 33, 42, 0.06);
}
.during-head h2 {
  margin: 0 0 1mm;
  font-size: 15pt;
  line-height: 1.1;
}
.during-head p {
  margin: 0;
  color: #57656d;
  font-size: 9.2pt;
  line-height: 1.45;
}
.variant-compact { min-height: 114mm; }
.shot-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 3mm;
}
.shot-card { display: flex; flex-direction: column; gap: 1.4mm; }
.shot-label {
  font-size: 6.9pt;
  text-transform: uppercase;
  letter-spacing: 0.15em;
  color: #7a766f;
}
.showcase-stage {
  display: grid;
  grid-template-columns: 1.45fr 0.95fr;
  gap: 3.5mm;
}
.showcase-primary .photo-shell { aspect-ratio: 4 / 3.15; }
.showcase-secondary {
  display: grid;
  gap: 2.6mm;
}
.showcase-secondary .photo-shell { aspect-ratio: 4 / 2.4; }
.showcase-extra-grid, .continuation-gallery {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 3mm;
}
.variant-continuation .photo-shell { aspect-ratio: 4 / 2.55; }
.closing-note {
  margin-top: 1mm;
  background: linear-gradient(180deg, rgba(255,255,255,0.88), rgba(247,243,237,0.92));
}
.closing-note p { color: #33414a; }
.disposal-section {
  padding: 4.8mm 5mm;
  border-radius: 5mm;
  background: rgba(255,255,255,0.82);
  border: 1px solid rgba(120,135,148,0.18);
}
.disposal-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 1.6mm;
}
.disposal-item {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 3mm;
  padding: 1.6mm 0;
  border-bottom: 1px solid rgba(150,160,172,0.18);
  font-size: 9.6pt;
  line-height: 1.4;
  color: #33414a;
}
.disposal-item:last-child { border-bottom: none; }
.disposal-name { font-weight: 600; }
.disposal-quantity {
  font-variant-numeric: tabular-nums;
  color: #6a7884;
  font-weight: 500;
}
""";

    private static string Encode(string value) => WebUtility.HtmlEncode(value);

    private static string EncodeAttribute(string value) => WebUtility.HtmlEncode(value);
}
