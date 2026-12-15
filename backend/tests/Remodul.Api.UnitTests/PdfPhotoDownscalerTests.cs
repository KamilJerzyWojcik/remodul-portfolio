using Remodul.Orders.Infrastructure.Persistence;
using SkiaSharp;

namespace Remodul.Api.UnitTests;

public sealed class PdfPhotoDownscalerTests
{
    [Fact]
    public void Large_photo_is_downscaled_to_max_long_edge_and_shrinks_bytes()
    {
        var source = CreateJpeg(4000, 3000);

        var (bytes, contentType) = PdfPhotoDownscaler.DownscaleForPdf(source, "image/jpeg");

        Assert.Equal("image/jpeg", contentType);
        Assert.True(bytes.Length < source.Length, "downscaled output should be smaller than the original");

        var (width, height) = Dimensions(bytes);
        Assert.Equal(PdfPhotoDownscaler.DefaultMaxLongEdgePx, Math.Max(width, height));
        // 4000x3000 -> 1600x1200 (aspect ratio preserved)
        Assert.Equal(1200, Math.Min(width, height));
    }

    [Fact]
    public void Wide_photo_preserves_aspect_ratio()
    {
        var source = CreateJpeg(4000, 2000);

        var (bytes, _) = PdfPhotoDownscaler.DownscaleForPdf(source, "image/jpeg");

        var (width, height) = Dimensions(bytes);
        Assert.Equal(1600, width);
        Assert.Equal(800, height);
    }

    [Fact]
    public void Small_jpeg_is_returned_unchanged()
    {
        var source = CreateJpeg(800, 600);

        var (bytes, contentType) = PdfPhotoDownscaler.DownscaleForPdf(source, "image/jpeg");

        Assert.Same(source, bytes);
        Assert.Equal("image/jpeg", contentType);
    }

    [Fact]
    public void Non_image_input_falls_back_to_original_without_throwing()
    {
        var source = "not an image"u8.ToArray();

        var (bytes, contentType) = PdfPhotoDownscaler.DownscaleForPdf(source, "image/jpeg");

        Assert.Same(source, bytes);
        Assert.Equal("image/jpeg", contentType);
    }

    [Fact]
    public void Large_png_is_re_encoded_as_jpeg()
    {
        var source = CreateImage(3000, 2000, SKEncodedImageFormat.Png);

        var (bytes, contentType) = PdfPhotoDownscaler.DownscaleForPdf(source, "image/png");

        Assert.Equal("image/jpeg", contentType);
        var (width, height) = Dimensions(bytes);
        Assert.Equal(1600, Math.Max(width, height));
    }

    private static byte[] CreateJpeg(int width, int height)
        => CreateImage(width, height, SKEncodedImageFormat.Jpeg);

    private static byte[] CreateImage(int width, int height, SKEncodedImageFormat format)
    {
        using var bitmap = new SKBitmap(width, height);
        using (var canvas = new SKCanvas(bitmap))
        {
            // Non-uniform content so JPEG cannot collapse it to a trivially tiny payload.
            canvas.Clear(SKColors.White);
            using var paint = new SKPaint { Color = SKColors.SteelBlue };
            for (var y = 0; y < height; y += 40)
            {
                for (var x = 0; x < width; x += 40)
                {
                    if (((x + y) / 40) % 2 == 0)
                        canvas.DrawRect(x, y, 38, 38, paint);
                }
            }
        }

        using var image = SKImage.FromBitmap(bitmap);
        using var data = image.Encode(format, 95);
        return data.ToArray();
    }

    private static (int Width, int Height) Dimensions(byte[] bytes)
    {
        using var bitmap = SKBitmap.Decode(bytes);
        Assert.NotNull(bitmap);
        return (bitmap.Width, bitmap.Height);
    }
}
