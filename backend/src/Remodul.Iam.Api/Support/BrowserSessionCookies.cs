using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Hosting;
using Remodul.Iam.Application.Auth;
using Remodul.SharedKernel.Web;

namespace Remodul.Iam.Api.Support;

public static class BrowserSessionCookies
{
    private const string LocalCookiePrefix = "remodul";
    private const string ProductionCookiePrefix = "__Host-remodul";
    private const string FirebaseHostingSessionCookieName = "__session";

    public const string CsrfHeaderName = "X-CSRF-Token";

    public static string ReadSessionId(HttpRequest request, IHostEnvironment environment, BrowserSessionSurface surface)
        => request.Cookies[GetSessionCookieName(environment, surface)] ?? string.Empty;

    public static void Append(
        HttpRequest request,
        HttpResponse response,
        IHostEnvironment environment,
        BrowserSessionSurface surface,
        CreatedBrowserSession session)
    {
        response.Cookies.Append(
            GetSessionCookieName(environment, surface),
            session.SessionId,
            BuildCookieOptions(request, environment, session.ExpiresAtUtc, httpOnly: true));

        AppendCsrf(request, response, environment, surface, session.CsrfToken, session.ExpiresAtUtc);
    }

    public static void AppendCsrf(
        HttpRequest request,
        HttpResponse response,
        IHostEnvironment environment,
        BrowserSessionSurface surface,
        string csrfToken,
        DateTimeOffset expiresAtUtc)
    {
        response.Cookies.Append(
            GetCsrfCookieName(environment, surface),
            csrfToken,
            BuildCookieOptions(request, environment, expiresAtUtc, httpOnly: false));
    }

    public static void Clear(HttpRequest request, HttpResponse response, IHostEnvironment environment, BrowserSessionSurface surface)
    {
        response.Cookies.Delete(GetSessionCookieName(environment, surface), BuildDeleteCookieOptions(request, environment, httpOnly: true));
        if (environment.IsProduction())
        {
            response.Cookies.Delete(GetLegacyProductionSessionCookieName(surface), BuildDeleteCookieOptions(request, environment, httpOnly: true));
        }

        response.Cookies.Delete(GetCsrfCookieName(environment, surface), BuildDeleteCookieOptions(request, environment, httpOnly: false));
    }

    private static CookieOptions BuildCookieOptions(
        HttpRequest request,
        IHostEnvironment environment,
        DateTimeOffset expiresAtUtc,
        bool httpOnly)
        => new()
        {
            HttpOnly = httpOnly,
            Secure = environment.IsProduction() || request.IsHttps,
            SameSite = SameSiteMode.Lax,
            Path = "/",
            Expires = expiresAtUtc,
        };

    private static CookieOptions BuildDeleteCookieOptions(HttpRequest request, IHostEnvironment environment, bool httpOnly)
        => new()
        {
            HttpOnly = httpOnly,
            Secure = environment.IsProduction() || request.IsHttps,
            SameSite = SameSiteMode.Lax,
            Path = "/",
        };

    private static string GetSessionCookieName(IHostEnvironment environment, BrowserSessionSurface surface)
        => environment.IsProduction()
            ? FirebaseHostingSessionCookieName
            : $"{LocalCookiePrefix}_{GetSurfaceSegment(surface)}_session";

    private static string GetCsrfCookieName(IHostEnvironment environment, BrowserSessionSurface surface)
        => $"{GetCookiePrefix(environment)}_{GetSurfaceSegment(surface)}_csrf";

    private static string GetLegacyProductionSessionCookieName(BrowserSessionSurface surface)
        => $"{ProductionCookiePrefix}_{GetSurfaceSegment(surface)}_session";

    private static string GetCookiePrefix(IHostEnvironment environment)
        => environment.IsProduction() ? ProductionCookiePrefix : LocalCookiePrefix;

    private static string GetSurfaceSegment(BrowserSessionSurface surface)
        => surface switch
        {
            BrowserSessionSurface.Web => "web",
            BrowserSessionSurface.Pwa => "pwa",
            _ => throw new ArgumentOutOfRangeException(nameof(surface), surface, null),
        };
}
