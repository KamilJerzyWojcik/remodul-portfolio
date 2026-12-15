using System.Net.Http.Json;

namespace Remodul.Api.IntegrationTests;

internal static class CookieSessionTestClient
{
    public static HttpClient CreateCookieSessionClient(this RemodulApiFactory factory, string browserSurface = "web")
        => factory.CreateDefaultClient(new CookieSessionHandler(browserSurface));

    public static async Task<AuthenticatedTestSession> LoginAsCookieSession(
        this RemodulApiFactory factory,
        string login,
        string password,
        string browserSurface = "web")
    {
        var handler = new CookieSessionHandler(browserSurface);
        var client = factory.CreateDefaultClient(handler);
        var response = await client.PostAsJsonAsync("/api/auth/login", new { login, password });
        response.EnsureSuccessStatusCode();

        var csrfResponse = await client.GetAsync("/api/auth/csrf");
        csrfResponse.EnsureSuccessStatusCode();

        var payload = await response.Content.ReadFromJsonAsync<LoginPayload>();
        if (payload is null)
        {
            client.Dispose();
            throw new InvalidOperationException("Login response did not include an auth payload.");
        }

        return new AuthenticatedTestSession(
            client,
            payload.AccountId,
            payload.Role,
            payload.AccountKind,
            payload.TenantAccountId,
            payload.OrdersRole,
            payload.CompanyName,
            handler.CookieHeader);
    }

    private sealed class CookieSessionHandler(string browserSurface) : DelegatingHandler
    {
        private const string CsrfHeaderName = "X-CSRF-Token";
        private const string BrowserSurfaceHeaderName = "X-Remodul-Surface";
        private const string TestRateLimitHeaderName = "X-Test-RateLimit-Key";
        private static readonly HashSet<HttpMethod> UnsafeMethods = [HttpMethod.Post, HttpMethod.Put, HttpMethod.Patch, HttpMethod.Delete];
        private readonly Dictionary<string, string> _cookies = new(StringComparer.Ordinal);
        private readonly string _browserSurface = browserSurface;
        private readonly string _testRateLimitKey = $"cookie-session-{Guid.NewGuid():N}";

        public string CookieHeader
            => string.Join("; ", _cookies.Select(cookie => $"{cookie.Key}={cookie.Value}"));

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            AttachBrowserSurfaceHeader(request);
            AttachTestRateLimitHeader(request);
            AttachCookies(request);
            AttachCsrfHeader(request);

            var response = await base.SendAsync(request, cancellationToken);
            StoreCookies(response);
            return response;
        }

        private void AttachBrowserSurfaceHeader(HttpRequestMessage request)
        {
            if (!request.Headers.Contains(BrowserSurfaceHeaderName))
                request.Headers.TryAddWithoutValidation(BrowserSurfaceHeaderName, _browserSurface);
        }

        private void AttachTestRateLimitHeader(HttpRequestMessage request)
        {
            if (!request.Headers.Contains(TestRateLimitHeaderName))
                request.Headers.TryAddWithoutValidation(TestRateLimitHeaderName, _testRateLimitKey);
        }

        private void AttachCookies(HttpRequestMessage request)
        {
            if (_cookies.Count == 0 || request.Headers.Contains("Cookie"))
                return;

            request.Headers.TryAddWithoutValidation(
                "Cookie",
                string.Join("; ", _cookies.Select(cookie => $"{cookie.Key}={cookie.Value}")));
        }

        private void AttachCsrfHeader(HttpRequestMessage request)
        {
            if (!UnsafeMethods.Contains(request.Method) || request.Headers.Contains(CsrfHeaderName))
                return;

            if (request.RequestUri?.AbsolutePath.Equals("/api/auth/login", StringComparison.OrdinalIgnoreCase) is true)
                return;

            var csrfCookieSuffix = _browserSurface.Equals("pwa", StringComparison.OrdinalIgnoreCase)
                ? "pwa"
                : "web";
            var csrfToken = TryGetCookie($"__Host-remodul_{csrfCookieSuffix}_csrf")
                ?? TryGetCookie($"remodul_{csrfCookieSuffix}_csrf");
            if (!string.IsNullOrWhiteSpace(csrfToken))
                request.Headers.TryAddWithoutValidation(CsrfHeaderName, csrfToken);
        }

        private string? TryGetCookie(string name)
            => _cookies.TryGetValue(name, out var value) ? value : null;

        private void StoreCookies(HttpResponseMessage response)
        {
            if (!response.Headers.TryGetValues("Set-Cookie", out var setCookieHeaders))
                return;

            foreach (var rawHeader in setCookieHeaders)
            {
                var firstPart = rawHeader.Split(';', 2)[0];
                var separatorIndex = firstPart.IndexOf('=');
                if (separatorIndex <= 0)
                    continue;

                var name = firstPart[..separatorIndex].Trim();
                var value = firstPart[(separatorIndex + 1)..].Trim();
                if (string.IsNullOrEmpty(value))
                    _cookies.Remove(name);
                else
                    _cookies[name] = value;
            }
        }
    }

    private sealed record LoginPayload(
        Guid AccountId,
        string Role,
        string AccountKind,
        Guid? TenantAccountId,
        string? OrdersRole,
        string CompanyName);
}

internal sealed record AuthenticatedTestSession(
    HttpClient Client,
    Guid AccountId,
    string Role,
    string AccountKind,
    Guid? TenantAccountId,
    string? OrdersRole,
    string CompanyName,
    string CookieHeader) : IDisposable
{
    public void Dispose()
        => Client.Dispose();
}
