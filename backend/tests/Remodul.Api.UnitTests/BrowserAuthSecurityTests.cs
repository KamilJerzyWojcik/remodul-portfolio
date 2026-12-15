using Remodul.Api.UnitTests.Architecture;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;
using Remodul.Iam.Api.Support;
using Remodul.Iam.Application.Auth;
using Remodul.SharedKernel.Web;

namespace Remodul.Api.UnitTests;

public sealed class BrowserAuthSecurityTests
{
    [Fact]
    public void Orders_realtime_hub_auth_does_not_read_access_token_query()
    {
        var programPath = Path.Combine(
            ArchitectureTestCommon.FindRepositoryRoot(),
            "backend",
            "src",
            "Remodul.Api",
            "Program.cs");

        var program = File.ReadAllText(programPath);

        Assert.DoesNotContain("access_token", program, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public void Browser_csrf_does_not_block_signalr_negotiate()
    {
        var csrfPath = Path.Combine(
            ArchitectureTestCommon.FindRepositoryRoot(),
            "backend",
            "src",
            "Remodul.Iam.Api",
            "Support",
            "BrowserCsrfProtection.cs");

        var csrf = File.ReadAllText(csrfPath);

        Assert.Contains("StartsWithSegments(\"/hubs\")", csrf, StringComparison.Ordinal);
    }

    [Fact]
    public void Production_session_cookie_uses_firebase_hosting_cookie_name()
    {
        var context = new DefaultHttpContext();
        context.Request.Scheme = "https";
        var environment = new TestHostEnvironment(Environments.Production);

        BrowserSessionCookies.Append(
            context.Request,
            context.Response,
            environment,
            BrowserSessionSurface.Web,
            new CreatedBrowserSession("session-id", "csrf-token", DateTimeOffset.UtcNow.AddDays(1)));

        Assert.True(context.Response.Headers.TryGetValue("Set-Cookie", out var setCookieHeaders));
        Assert.Contains(setCookieHeaders, cookie => cookie.StartsWith("__session=", StringComparison.Ordinal)
            && cookie.Contains("httponly", StringComparison.OrdinalIgnoreCase)
            && cookie.Contains("secure", StringComparison.OrdinalIgnoreCase)
            && cookie.Contains("samesite=lax", StringComparison.OrdinalIgnoreCase));
        Assert.DoesNotContain(setCookieHeaders, cookie => cookie.StartsWith("__Host-remodul_web_session=", StringComparison.Ordinal));
    }

    [Fact]
    public void Production_logout_clears_firebase_and_legacy_session_cookies()
    {
        var context = new DefaultHttpContext();
        context.Request.Scheme = "https";
        var environment = new TestHostEnvironment(Environments.Production);

        BrowserSessionCookies.Clear(
            context.Request,
            context.Response,
            environment,
            BrowserSessionSurface.Web);

        Assert.True(context.Response.Headers.TryGetValue("Set-Cookie", out var setCookieHeaders));
        Assert.Contains(setCookieHeaders, cookie => cookie.StartsWith("__session=", StringComparison.Ordinal)
            && cookie.Contains("expires=", StringComparison.OrdinalIgnoreCase));
        Assert.Contains(setCookieHeaders, cookie => cookie.StartsWith("__Host-remodul_web_session=", StringComparison.Ordinal)
            && cookie.Contains("expires=", StringComparison.OrdinalIgnoreCase));
        Assert.Contains(setCookieHeaders, cookie => cookie.StartsWith("__Host-remodul_web_csrf=", StringComparison.Ordinal)
            && cookie.Contains("expires=", StringComparison.OrdinalIgnoreCase));
    }

    private sealed class TestHostEnvironment(string environmentName) : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = environmentName;
        public string ApplicationName { get; set; } = "Remodul.Api.UnitTests";
        public string ContentRootPath { get; set; } = Directory.GetCurrentDirectory();
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }
}
