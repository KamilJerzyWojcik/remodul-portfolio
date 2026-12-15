using Microsoft.Playwright;

namespace Remodul.Orders.Infrastructure.Persistence;

internal sealed class PlaywrightOrdersGeneratedWorkDocumentationPdfRenderer : IOrdersGeneratedWorkDocumentationPdfRenderer
{
    public async Task<byte[]> Render(GeneratedWorkDocumentationPdfRenderRequest request, CancellationToken ct)
    {
        ct.ThrowIfCancellationRequested();

        using var playwright = await Playwright.CreateAsync();
        await using var browser = await playwright.Chromium.LaunchAsync(
            new BrowserTypeLaunchOptions
            {
                Headless = true,
                ChromiumSandbox = false,
                Timeout = 60000,
            });
        await using var context = await browser.NewContextAsync(
            new BrowserNewContextOptions
            {
                ViewportSize = new ViewportSize { Width = 1440, Height = 2048 },
                ColorScheme = ColorScheme.Light,
                Locale = "pl-PL",
            });

        var page = await context.NewPageAsync();
        await page.EmulateMediaAsync(
            new PageEmulateMediaOptions
            {
                Media = Media.Print,
                ColorScheme = ColorScheme.Light,
            });
        await page.SetContentAsync(
            request.Html,
            new PageSetContentOptions
            {
                WaitUntil = WaitUntilState.Load,
                Timeout = 60000,
            });
        await page.WaitForFunctionAsync(
            "() => window.__pdfReady === true",
            null,
            new PageWaitForFunctionOptions { Timeout = 60000 });

        var pdf = await page.PdfAsync(
            new PagePdfOptions
            {
                PreferCSSPageSize = true,
                PrintBackground = true,
                Margin = new Margin
                {
                    Top = "0",
                    Right = "0",
                    Bottom = "0",
                    Left = "0",
                },
            });

        await context.CloseAsync();
        await browser.CloseAsync();
        return pdf;
    }
}
