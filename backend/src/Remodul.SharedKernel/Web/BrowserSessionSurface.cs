using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Primitives;

namespace Remodul.SharedKernel.Web;

public enum BrowserSessionSurface
{
    Web,
    Pwa,
}

/// <summary>
/// Single source of truth for resolving whether an HTTP request comes from the web or the PWA surface.
/// Shared across modules (IAM auth/session/CSRF and the Orders realtime hub) so the header/origin/host
/// rules cannot drift between authentication and realtime auto-join.
/// </summary>
public static class BrowserSessionSurfaceResolver
{
    public const string HeaderName = "X-Remodul-Surface";

    public static bool TryResolveRequired(HttpRequest request, out BrowserSessionSurface surface)
        => TryResolveHeader(request, out surface);

    public static bool TryResolveForAuthentication(HttpRequest request, out BrowserSessionSurface surface)
    {
        if (TryResolveHeader(request, out surface))
            return true;

        return IsHeaderMissing(request) && IsHubRequest(request) && TryResolveBrowserOrigin(request, out surface);
    }

    private static bool TryResolveHeader(HttpRequest request, out BrowserSessionSurface surface)
    {
        surface = default;
        if (!request.Headers.TryGetValue(HeaderName, out var rawSurface) || StringValues.IsNullOrEmpty(rawSurface))
            return false;

        return TryParse(rawSurface.ToString(), out surface);
    }

    private static bool IsHeaderMissing(HttpRequest request)
        => !request.Headers.TryGetValue(HeaderName, out var rawSurface) || StringValues.IsNullOrEmpty(rawSurface);

    private static bool IsHubRequest(HttpRequest request)
        => request.Path.StartsWithSegments("/hubs", StringComparison.OrdinalIgnoreCase);

    private static bool TryResolveBrowserOrigin(HttpRequest request, out BrowserSessionSurface surface)
    {
        if (TryResolveFromUri(request.Headers.Origin.ToString(), out surface))
            return true;

        if (TryResolveFromUri(request.Headers.Referer.ToString(), out surface))
            return true;

        return TryResolveFromHost(request.Host.Host, request.Host.Port, out surface);
    }

    private static bool TryResolveFromUri(string rawUri, out BrowserSessionSurface surface)
    {
        surface = default;
        return Uri.TryCreate(rawUri, UriKind.Absolute, out var uri)
            && TryResolveFromHost(uri.Host, uri.Port, out surface);
    }

    private static bool TryResolveFromHost(string? host, int? port, out BrowserSessionSurface surface)
    {
        surface = default;
        if (string.IsNullOrWhiteSpace(host))
            return false;

        if (IsPwaHost(host, port))
        {
            surface = BrowserSessionSurface.Pwa;
            return true;
        }

        surface = BrowserSessionSurface.Web;
        return true;
    }

    private static bool TryParse(string rawSurface, out BrowserSessionSurface surface)
    {
        surface = default;
        return rawSurface.Trim().ToLowerInvariant() switch
        {
            "web" => SetSurface(BrowserSessionSurface.Web, out surface),
            "pwa" => SetSurface(BrowserSessionSurface.Pwa, out surface),
            _ => false,
        };
    }

    private static bool IsPwaHost(string host, int? port)
        => port == 5174
            || host.Equals("pwa", StringComparison.OrdinalIgnoreCase)
            || host.StartsWith("pwa.", StringComparison.OrdinalIgnoreCase)
            || host.Contains("-pwa.", StringComparison.OrdinalIgnoreCase);

    private static bool SetSurface(BrowserSessionSurface value, out BrowserSessionSurface surface)
    {
        surface = value;
        return true;
    }
}
