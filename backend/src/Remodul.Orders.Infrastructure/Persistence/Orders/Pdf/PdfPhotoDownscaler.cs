using SkiaSharp;

namespace Remodul.Orders.Infrastructure.Persistence;

/// <summary>
/// Downscales embedded work-documentation photos before they are inlined as base64 into the
/// generated PDF HTML. Full-resolution camera photos are decoded by Chromium into raw RGBA
/// bitmaps all at once during PDF rendering, which previously exhausted the Cloud Run memory
/// limit and crashed the container (OOM / signal 9). Shrinking the longest edge to a print-
/// realistic size removes the source of that pressure.
/// </summary>
internal static class PdfPhotoDownscaler
{
    /// <summary>Longest edge of the re-encoded photo, in pixels. A4 3-column grid (~60mm/cell)
    /// stays crisp far below this; the headroom covers full-bleed K1/K2/K3 stages.</summary>
    public const int DefaultMaxLongEdgePx = 1600;

    /// <summary>JPEG quality for re-encoded photos. Visually sufficient for documentation.</summary>
    public const int DefaultJpegQuality = 82;

    private const string JpegContentType = "image/jpeg";

    /// <summary>
    /// Returns a downscaled JPEG for large raster photos, or the original bytes untouched when
    /// the input is already small enough, is not a decodable image, or anything goes wrong.
    /// Never throws: on any failure the original bytes and content type are returned so the PDF
    /// still embeds whatever it embedded before.
    /// </summary>
    public static (byte[] Bytes, string ContentType) DownscaleForPdf(
        byte[] source,
        string originalContentType,
        int maxLongEdgePx = DefaultMaxLongEdgePx,
        int jpegQuality = DefaultJpegQuality)
    {
        if (source.Length == 0)
            return (source, originalContentType);

        try
        {
            using var data = SKData.CreateCopy(source);
            using var codec = SKCodec.Create(data);
            if (codec is null)
                return (source, originalContentType);

            var origin = codec.EncodedOrigin;
            var encodedSize = codec.Info.Size;
            var longEdge = Math.Max(encodedSize.Width, encodedSize.Height);

            var alreadyUpright = origin is SKEncodedOrigin.TopLeft;
            var alreadyJpeg = string.Equals(originalContentType, JpegContentType, StringComparison.OrdinalIgnoreCase);

            // Small JPEG with no orientation to bake in: keep the original bytes verbatim,
            // avoiding a needless re-encode (and the quality loss it would cost).
            if (alreadyUpright && alreadyJpeg && longEdge <= maxLongEdgePx)
                return (source, originalContentType);

            using var decoded = SKBitmap.Decode(codec);
            if (decoded is null)
                return (source, originalContentType);

            using var upright = ApplyOrientation(decoded, origin);
            using var scaled = ScaleToLongEdge(upright, maxLongEdgePx);
            var target = scaled ?? upright;

            using var image = SKImage.FromBitmap(target);
            using var encoded = image.Encode(SKEncodedImageFormat.Jpeg, jpegQuality);
            if (encoded is null)
                return (source, originalContentType);

            return (encoded.ToArray(), JpegContentType);
        }
        catch
        {
            // Decoding/encoding is best-effort; a corrupt or exotic image must not break PDF generation.
            return (source, originalContentType);
        }
    }

    /// <summary>Returns a resized copy capped at <paramref name="maxLongEdgePx"/>, or null when
    /// the bitmap already fits and needs no scaling.</summary>
    private static SKBitmap? ScaleToLongEdge(SKBitmap bitmap, int maxLongEdgePx)
    {
        var longEdge = Math.Max(bitmap.Width, bitmap.Height);
        if (longEdge <= maxLongEdgePx)
            return null;

        var scale = maxLongEdgePx / (double)longEdge;
        var targetWidth = Math.Max(1, (int)Math.Round(bitmap.Width * scale));
        var targetHeight = Math.Max(1, (int)Math.Round(bitmap.Height * scale));

        var info = new SKImageInfo(targetWidth, targetHeight, bitmap.ColorType, bitmap.AlphaType);
        var sampling = new SKSamplingOptions(SKCubicResampler.Mitchell);
        return bitmap.Resize(info, sampling);
    }

    /// <summary>Bakes the EXIF orientation into upright pixels so phone photos are not rendered
    /// rotated once the orientation tag is dropped by the JPEG re-encode.</summary>
    private static SKBitmap ApplyOrientation(SKBitmap bitmap, SKEncodedOrigin origin)
    {
        if (origin is SKEncodedOrigin.TopLeft or SKEncodedOrigin.Default)
            return Copy(bitmap);

        var swapsDimensions = origin is SKEncodedOrigin.LeftTop
            or SKEncodedOrigin.RightTop
            or SKEncodedOrigin.RightBottom
            or SKEncodedOrigin.LeftBottom;

        var width = swapsDimensions ? bitmap.Height : bitmap.Width;
        var height = swapsDimensions ? bitmap.Width : bitmap.Height;

        var rotated = new SKBitmap(width, height);
        using (var canvas = new SKCanvas(rotated))
        {
            switch (origin)
            {
                case SKEncodedOrigin.TopRight: // mirror horizontally
                    canvas.Translate(width, 0);
                    canvas.Scale(-1, 1);
                    break;
                case SKEncodedOrigin.BottomRight: // rotate 180
                    canvas.Translate(width, height);
                    canvas.RotateDegrees(180);
                    break;
                case SKEncodedOrigin.BottomLeft: // mirror vertically
                    canvas.Translate(0, height);
                    canvas.Scale(1, -1);
                    break;
                case SKEncodedOrigin.LeftTop: // transpose
                    canvas.RotateDegrees(90);
                    canvas.Scale(1, -1);
                    break;
                case SKEncodedOrigin.RightTop: // rotate 90 CW
                    canvas.Translate(width, 0);
                    canvas.RotateDegrees(90);
                    break;
                case SKEncodedOrigin.RightBottom: // transverse
                    canvas.Translate(width, 0);
                    canvas.RotateDegrees(90);
                    canvas.Translate(bitmap.Width, 0);
                    canvas.Scale(-1, 1);
                    break;
                case SKEncodedOrigin.LeftBottom: // rotate 270 CW
                    canvas.Translate(0, height);
                    canvas.RotateDegrees(270);
                    break;
            }

            canvas.DrawBitmap(bitmap, 0, 0);
        }

        return rotated;
    }

    private static SKBitmap Copy(SKBitmap bitmap)
    {
        var clone = new SKBitmap(bitmap.Width, bitmap.Height, bitmap.ColorType, bitmap.AlphaType);
        using (var canvas = new SKCanvas(clone))
        {
            canvas.DrawBitmap(bitmap, 0, 0);
        }

        return clone;
    }
}
