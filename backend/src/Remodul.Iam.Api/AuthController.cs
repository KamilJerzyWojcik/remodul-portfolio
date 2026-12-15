using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Hosting;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Remodul.Iam.Api.Contracts;
using Remodul.Iam.Api.Support;
using Remodul.Iam.Application.Auth;
using Remodul.Iam.Domain;
using Remodul.SharedKernel.Validation;
using Remodul.SharedKernel.Web;

namespace Remodul.Iam.Api;

[ApiController]
[Route("api/auth")]
public sealed class AuthController : ControllerBase
{
    [HttpPost("login")]
    [AllowAnonymous]
    [EnableRateLimiting("login-burst")]
    public async Task<IResult> Login(
        LoginRequest request,
        [FromServices] Login loginUseCase,
        [FromServices] ILoginAttemptGuard loginAttemptGuard,
        [FromServices] ResolveAuthContext resolveAuthContext,
        [FromServices] CreateBrowserSession createBrowserSession,
        [FromServices] IHostEnvironment environment,
        CancellationToken ct)
    {
        if (!TryResolveBrowserSurface(out var surface, out var surfaceError))
            return surfaceError;

        var validationErrors = ValidateLoginRequest(request);
        if (validationErrors.Count > 0)
            return ApiErrorRules.ApiBadRequest("VALIDATION_REQUIRED_FIELD", validationErrors);

        var normalizedLogin = CommonInputValidation.Normalize(request.Login).ToLowerInvariant();
        var lockout = loginAttemptGuard.Evaluate(normalizedLogin);
        if (lockout.IsLocked)
        {
            if (lockout.RetryAfter is { } retryAfter)
            {
                Response.Headers.RetryAfter = Math.Max(1, (int)Math.Ceiling(retryAfter.TotalSeconds)).ToString();
            }

            return Results.Json(new { code = "LOGIN_TEMPORARILY_LOCKED" }, statusCode: StatusCodes.Status429TooManyRequests);
        }

        var result = await loginUseCase.Handle(new LoginCommand(normalizedLogin, request.Password), ct);

        return result switch
        {
            LoginResult.Success success => await BuildLoginSuccessResponse(
                success.Response,
                normalizedLogin,
                loginAttemptGuard,
                resolveAuthContext,
                createBrowserSession,
                environment,
                surface,
                ct),
            LoginResult.AccountDeactivated => BuildFailedLoginResponse(loginAttemptGuard, normalizedLogin, "ACCOUNT_DEACTIVATED", StatusCodes.Status403Forbidden),
            LoginResult.InvalidCredentials => BuildFailedLoginResponse(loginAttemptGuard, normalizedLogin, "INVALID_CREDENTIALS", StatusCodes.Status401Unauthorized),
            _ => Results.Problem("Unsupported login result."),
        };
    }

    [HttpGet("me")]
    [Authorize]
    public async Task<IResult> Me(
        [FromServices] ResolveAuthContext resolveAuthContext,
        CancellationToken ct)
    {
        var sub = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub");
        var role = User.FindFirstValue(ClaimTypes.Role);
        var accountKind = ParseAccountKind(User.FindFirstValue("accountKind"), role);
        var companyName = User.FindFirstValue("companyName");

        if (!Guid.TryParse(sub, out var accountId))
        {
            var ordersRole = ApiRoleMappingRules.GetDefaultOrdersV2Role(accountKind, role);
            return Results.Ok(new
            {
                accountId = sub,
                role,
                tenantRole = role,
                accountKind = accountKind.ToString(),
                ordersRole,
                tenantAccountId = (Guid?)null,
                companyName,
                displayName = companyName,
            });
        }

        var resolved = await resolveAuthContext.Handle(new ResolveAuthContextCommand(accountId, role, companyName, accountKind), ct);
        if (IsOrdersActorProfileInvalid(resolved))
            return ApiErrorRules.ApiUnauthorized("ORDERS_ACTOR_PROFILE_INVALID");

        return Results.Ok(new
        {
            accountId = resolved.AccountId,
            role = resolved.Role,
            tenantRole = resolved.TenantRole,
            accountKind = resolved.AccountKind.ToString(),
            ordersRole = resolved.OrdersRole,
            tenantAccountId = resolved.TenantAccountId,
            companyName = resolved.CompanyName,
            displayName = ResolveDisplayName(resolved),
        });
    }

    [HttpGet("csrf")]
    [Authorize]
    public async Task<IResult> Csrf(
        [FromServices] RefreshBrowserSessionCsrf refreshCsrf,
        [FromServices] IHostEnvironment environment,
        CancellationToken ct)
    {
        if (!TryResolveBrowserSurface(out var surface, out var surfaceError))
            return surfaceError;

        var sessionId = BrowserSessionCookies.ReadSessionId(Request, environment, surface);
        if (string.IsNullOrWhiteSpace(sessionId))
            return ApiErrorRules.ApiUnauthorized("AUTH_INVALID");

        var session = await refreshCsrf.Handle(new RefreshBrowserSessionCsrfCommand(sessionId), ct);
        if (session is null)
            return ApiErrorRules.ApiUnauthorized("AUTH_INVALID");

        BrowserSessionCookies.AppendCsrf(Request, Response, environment, surface, session.CsrfToken, session.ExpiresAtUtc);

        return Results.Ok(new { csrfToken = session.CsrfToken });
    }

    [HttpPost("logout")]
    [Authorize]
    public async Task<IResult> Logout(
        [FromServices] RevokeBrowserSession revokeSession,
        [FromServices] IHostEnvironment environment,
        CancellationToken ct)
    {
        if (!TryResolveBrowserSurface(out var surface, out var surfaceError))
            return surfaceError;

        var sessionId = BrowserSessionCookies.ReadSessionId(Request, environment, surface);
        if (!string.IsNullOrWhiteSpace(sessionId))
        {
            await revokeSession.Handle(sessionId, ct);
        }

        BrowserSessionCookies.Clear(Request, Response, environment, surface);

        return Results.NoContent();
    }

    private async Task<IResult> BuildLoginSuccessResponse(
        LoginResponse response,
        string login,
        ILoginAttemptGuard loginAttemptGuard,
        ResolveAuthContext resolveAuthContext,
        CreateBrowserSession createBrowserSession,
        IHostEnvironment environment,
        BrowserSessionSurface surface,
        CancellationToken ct)
    {
        loginAttemptGuard.RegisterSuccess(login);
        return await BuildLoginSuccessResponse(response, resolveAuthContext, createBrowserSession, environment, surface, ct);
    }

    private static IResult BuildFailedLoginResponse(
        ILoginAttemptGuard loginAttemptGuard,
        string login,
        string code,
        int statusCode)
    {
        loginAttemptGuard.RegisterFailure(login);
        return Results.Json(new { code }, statusCode: statusCode);
    }

    private async Task<IResult> BuildLoginSuccessResponse(
        LoginResponse response,
        ResolveAuthContext resolveAuthContext,
        CreateBrowserSession createBrowserSession,
        IHostEnvironment environment,
        BrowserSessionSurface surface,
        CancellationToken ct)
    {
        var resolved = await resolveAuthContext.Handle(
            new ResolveAuthContextCommand(response.AccountId, response.Role.ToString(), response.CompanyName, response.AccountKind),
            ct);
        if (IsOrdersActorProfileInvalid(resolved))
            return ApiErrorRules.ApiUnauthorized("ORDERS_ACTOR_PROFILE_INVALID");

        var browserSession = await createBrowserSession.Handle(
            new CreateBrowserSessionCommand(
                response.AccountId,
                response.Role,
                response.AccountKind,
                response.CompanyName,
                "password",
                Request.Headers.UserAgent.ToString(),
                HttpContext.Connection.RemoteIpAddress?.ToString()),
            ct);
        BrowserSessionCookies.Append(Request, Response, environment, surface, browserSession);

        return Results.Ok(new
        {
            role = resolved.Role,
            tenantRole = resolved.TenantRole,
            accountKind = resolved.AccountKind.ToString(),
            ordersRole = resolved.OrdersRole,
            tenantAccountId = resolved.TenantAccountId,
            accountId = resolved.AccountId,
            companyName = resolved.CompanyName,
            displayName = ResolveDisplayName(resolved),
        });
    }

    private static bool IsOrdersActorProfileInvalid(ResolvedAuthContext resolved)
        => resolved.AccountKind is AccountKind.OrdersActor && string.IsNullOrWhiteSpace(resolved.OrdersRole);

    private static string? ResolveDisplayName(ResolvedAuthContext resolved)
        => string.IsNullOrWhiteSpace(resolved.DisplayName)
            ? resolved.CompanyName
            : resolved.DisplayName;

    private bool TryResolveBrowserSurface(out BrowserSessionSurface surface, out IResult error)
    {
        if (BrowserSessionSurfaceResolver.TryResolveRequired(Request, out surface))
        {
            error = Results.Empty;
            return true;
        }

        error = ApiErrorRules.ApiBadRequest("BROWSER_SURFACE_REQUIRED");
        return false;
    }

    private static AccountKind ParseAccountKind(string? rawAccountKind, string? role)
    {
        if (Enum.TryParse<AccountKind>(rawAccountKind, ignoreCase: true, out var parsed))
            return parsed;

        return role switch
        {
            "Admin" => AccountKind.Admin,
            "Client" or "Contractor" => AccountKind.TenantOwner,
            _ => AccountKind.TenantOwner,
        };
    }

    private static List<ApiFieldError> ValidateLoginRequest(LoginRequest request)
    {
        var errors = new List<(string Field, string Message)>();
        CommonInputValidation.AddLogin(errors, "login", request.Login);
        CommonInputValidation.AddRequiredText(errors, "password", request.Password, CommonInputValidation.PasswordMaxLength);
        return errors.Select(x => new ApiFieldError(x.Field, x.Message)).ToList();
    }
}
