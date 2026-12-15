using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Remodul.Iam.Application.Ports;
using Remodul.SharedKernel.Web;

namespace Remodul.Iam.Api.Support;

public static class BrowserCsrfProtection
{
    private static readonly HashSet<string> UnsafeMethods = new(StringComparer.OrdinalIgnoreCase)
    {
        HttpMethods.Post,
        HttpMethods.Put,
        HttpMethods.Patch,
        HttpMethods.Delete,
    };

    public static IApplicationBuilder UseBrowserCsrfProtection(this IApplicationBuilder app)
        => app.Use(async (context, next) =>
        {
            if (!ShouldValidate(context))
            {
                await next();
                return;
            }

            var environment = context.RequestServices.GetRequiredService<IHostEnvironment>();
            var sessions = context.RequestServices.GetRequiredService<IBrowserSessionStore>();
            var timeProvider = context.RequestServices.GetRequiredService<TimeProvider>();
            if (!BrowserSessionSurfaceResolver.TryResolveRequired(context.Request, out var surface))
            {
                await ApiErrorRules.ApiError(StatusCodes.Status403Forbidden, "CSRF_INVALID").ExecuteAsync(context);
                return;
            }

            var sessionId = BrowserSessionCookies.ReadSessionId(context.Request, environment, surface);
            var csrfToken = context.Request.Headers[BrowserSessionCookies.CsrfHeaderName].ToString();

            if (string.IsNullOrWhiteSpace(sessionId)
                || string.IsNullOrWhiteSpace(csrfToken)
                || !await sessions.ValidateCsrfToken(sessionId, csrfToken, timeProvider.GetUtcNow(), context.RequestAborted))
            {
                await ApiErrorRules.ApiError(StatusCodes.Status403Forbidden, "CSRF_INVALID").ExecuteAsync(context);
                return;
            }

            await next();
        });

    private static bool ShouldValidate(HttpContext context)
    {
        if (!UnsafeMethods.Contains(context.Request.Method))
            return false;

        if (context.Request.Path.Equals("/api/auth/login", StringComparison.OrdinalIgnoreCase))
            return false;

        if (context.Request.Path.StartsWithSegments("/hubs"))
            return false;

        if (context.User.Identity?.IsAuthenticated is not true)
            return false;

        return true;
    }
}
