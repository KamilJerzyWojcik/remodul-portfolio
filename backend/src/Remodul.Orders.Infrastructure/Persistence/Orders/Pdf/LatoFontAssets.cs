using System.Reflection;
using System.Text;

namespace Remodul.Orders.Infrastructure.Persistence;

// Loads Lato WOFF2 font files embedded in the assembly and produces the
// @font-face CSS block that PDF renderers (Playwright) inject so the
// generated documents look identical to the in-app UI.
//
// Subset (latin + latin-ext) covers PL diacritics. Weights: 400, 700,
// 400 italic — matches the @fontsource/lato CSS imported by the web
// and pwa apps. Lato has no 600 weight upstream.
internal static class LatoFontAssets
{
    private const string ResourcePrefix = "Remodul.Orders.Infrastructure.Pdf.Assets.Fonts.lato.";

    private static readonly FontFaceDescriptor[] Faces =
    [
        new("Lato", "400", "normal", "lato-latin-400-normal.woff2", "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+2000-206F, U+2074, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD"),
        new("Lato", "400", "normal", "lato-latin-ext-400-normal.woff2", "U+0100-024F, U+0259, U+1E00-1EFF, U+2020, U+20A0-20AB, U+20AD-20CF, U+2113, U+2C60-2C7F, U+A720-A7FF"),
        new("Lato", "700", "normal", "lato-latin-700-normal.woff2", "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+2000-206F, U+2074, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD"),
        new("Lato", "700", "normal", "lato-latin-ext-700-normal.woff2", "U+0100-024F, U+0259, U+1E00-1EFF, U+2020, U+20A0-20AB, U+20AD-20CF, U+2113, U+2C60-2C7F, U+A720-A7FF"),
        new("Lato", "400", "italic", "lato-latin-400-italic.woff2", "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+2000-206F, U+2074, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD"),
        new("Lato", "400", "italic", "lato-latin-ext-400-italic.woff2", "U+0100-024F, U+0259, U+1E00-1EFF, U+2020, U+20A0-20AB, U+20AD-20CF, U+2113, U+2C60-2C7F, U+A720-A7FF"),
    ];

    private static readonly Lazy<string> CachedCss = new(BuildCss, isThreadSafe: true);

    public static string FontFaceCss => CachedCss.Value;

    private static string BuildCss()
    {
        var assembly = typeof(LatoFontAssets).Assembly;
        var builder = new StringBuilder();
        foreach (var face in Faces)
        {
            var bytes = ReadEmbeddedFont(assembly, face.FileName);
            var base64 = Convert.ToBase64String(bytes);
            builder.AppendLine("@font-face {");
            builder.AppendLine($"  font-family: '{face.Family}';");
            builder.AppendLine($"  font-style: {face.Style};");
            builder.AppendLine($"  font-weight: {face.Weight};");
            builder.AppendLine("  font-display: block;");
            builder.AppendLine($"  src: url(data:font/woff2;base64,{base64}) format('woff2');");
            builder.AppendLine($"  unicode-range: {face.UnicodeRange};");
            builder.AppendLine("}");
        }
        return builder.ToString();
    }

    private static byte[] ReadEmbeddedFont(Assembly assembly, string fileName)
    {
        var resourceName = ResourcePrefix + fileName;
        using var stream = assembly.GetManifestResourceStream(resourceName)
            ?? throw new InvalidOperationException($"Embedded font resource not found: {resourceName}");
        using var buffer = new MemoryStream();
        stream.CopyTo(buffer);
        return buffer.ToArray();
    }

    private sealed record FontFaceDescriptor(
        string Family,
        string Weight,
        string Style,
        string FileName,
        string UnicodeRange);
}
