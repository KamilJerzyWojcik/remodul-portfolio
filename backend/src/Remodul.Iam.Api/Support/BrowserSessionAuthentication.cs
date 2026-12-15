using System.Security.Claims;
using System.Text.Encodings.Web;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Remodul.Iam.Application.Ports;
using Remodul.SharedKernel.Web;

namespace Remodul.Iam.Api.Support;

public static class BrowserSessionAuthenticationDefaults
{
    public const string Scheme = "RemodulBrowserSession";
}

public sealed class BrowserSessionAuthenticationHandler(
    IOptionsMonitor<AuthenticationSchemeOptions> options,
    ILoggerFactory logger,
    UrlEncoder encoder,
    IBrowserSessionStore sessions,
    TimeProvider timeProvider,
    IHostEnvironment environment)
    : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
{
    private readonly IBrowserSessionStore _sessions = sessions;
    private readonly TimeProvider _timeProvider = timeProvider;
    private readonly IHostEnvironment _environment = environment;

    protected override async Task<AuthenticateResult> HandleAuthenticateAsync()
    {
        if (!BrowserSessionSurfaceResolver.TryResolveForAuthentication(Request, out var surface))
            return AuthenticateResult.NoResult();

        var sessionId = BrowserSessionCookies.ReadSessionId(Request, _environment, surface);
        if (string.IsNullOrWhiteSpace(sessionId))
            return AuthenticateResult.NoResult();

        var principal = await _sessions.GetValidSession(sessionId, _timeProvider.GetUtcNow(), Context.RequestAborted);
        if (principal is null)
            return AuthenticateResult.Fail("Invalid browser session.");

        var claims = new List<Claim>
        {
            new("sub", principal.AccountId.ToString()),
            new(ClaimTypes.NameIdentifier, principal.AccountId.ToString()),
            new(ClaimTypes.Role, principal.Role.ToString()),
            new("accountKind", principal.AccountKind.ToString()),
            new("companyName", principal.CompanyName),
        };

        var identity = new ClaimsIdentity(claims, Scheme.Name);
        return AuthenticateResult.Success(new AuthenticationTicket(new ClaimsPrincipal(identity), Scheme.Name));
    }

    protected override Task HandleChallengeAsync(AuthenticationProperties properties)
        => ApiErrorRules.ApiError(StatusCodes.Status401Unauthorized, "AUTH_INVALID").ExecuteAsync(Context);

    protected override Task HandleForbiddenAsync(AuthenticationProperties properties)
        => ApiErrorRules.ApiError(StatusCodes.Status403Forbidden, "NOT_AUTHORIZED").ExecuteAsync(Context);
}
