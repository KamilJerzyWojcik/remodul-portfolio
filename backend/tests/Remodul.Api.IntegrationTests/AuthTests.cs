using System.Net;
using System.Net.Http.Json;
using System.Globalization;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Remodul.Iam.Infrastructure;
using Remodul.Api.Infrastructure.Persistence;
using Remodul.Iam.Application.Ports;
using Remodul.Iam.Domain;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Api.IntegrationTests;

public sealed class AuthTests(PostgresDatabaseFixture fixture) : IClassFixture<PostgresDatabaseFixture>
{
    private readonly PostgresDatabaseFixture _fixture = fixture;

    [Fact]
    public async Task Seeded_admin_exists_after_first_start()
    {
        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();

        var anyAdmin = await db.Set<AccountEntity>().AnyAsync(x => x.Role == AccountRole.Admin);

        Assert.True(anyAdmin);
    }

    [Fact]
    public async Task Admin_can_login_and_call_me_with_session_cookie()
    {
        using var client = CreateBrowserClient();
        var loginResponse = await PostLogin(client, "admin", "admin", NewRateLimitKey());

        Assert.Equal(HttpStatusCode.OK, loginResponse.StatusCode);
        AssertLoginIssuedSessionCookies(loginResponse, BrowserTestSurface.Web);

        var loginBody = await loginResponse.Content.ReadAsStringAsync();
        using var loginDocument = JsonDocument.Parse(loginBody);
        Assert.False(loginDocument.RootElement.TryGetProperty("token", out _));

        var login = JsonSerializer.Deserialize<LoginResponse>(loginBody, JsonOptions);
        Assert.NotNull(login);
        Assert.Equal("Admin", login.Role);
        Assert.Equal("Admin", login.AccountKind);
        Assert.Equal("Admin", login.CompanyName);
        Assert.NotEqual(Guid.Empty, login.AccountId);

        var meResponse = await client.GetAsync("/api/auth/me");

        Assert.Equal(HttpStatusCode.OK, meResponse.StatusCode);

        var me = await meResponse.Content.ReadFromJsonAsync<MeResponse>();
        Assert.NotNull(me);
        Assert.Equal(login.AccountId, me.AccountId);
        Assert.Equal("Admin", me.Role);
        Assert.Equal("Admin", me.AccountKind);
        Assert.Equal("Admin", me.CompanyName);
    }

    [Fact]
    public async Task Production_session_survives_firebase_hosting_cookie_filter()
    {
        await using var productionFactory = CreateProductionFactory();
        using var client = CreateProductionBrowserClient(productionFactory);
        var loginResponse = await PostLogin(client, "admin", "admin", NewRateLimitKey(), BrowserTestSurface.Web);

        Assert.Equal(HttpStatusCode.OK, loginResponse.StatusCode);
        AssertLoginIssuedProductionSessionCookie(loginResponse);
        var sessionCookieValue = GetSetCookieValue(loginResponse, "__session");

        using var meRequest = CreateSurfaceRequest(HttpMethod.Get, "/api/auth/me", BrowserTestSurface.Web);
        meRequest.Headers.TryAddWithoutValidation("Cookie", $"__session={sessionCookieValue}");
        var meResponse = await client.SendAsync(meRequest);

        Assert.Equal(HttpStatusCode.OK, meResponse.StatusCode);
        var me = await meResponse.Content.ReadFromJsonAsync<MeResponse>();
        Assert.NotNull(me);
        Assert.Equal("Admin", me.Role);
        Assert.Equal("Admin", me.AccountKind);
    }

    [Fact]
    public async Task Browser_login_session_cookie_uses_long_field_worker_lifetime()
    {
        using var client = CreateBrowserClient();
        var beforeLoginUtc = DateTimeOffset.UtcNow;

        var loginResponse = await PostLogin(client, "admin", "admin", NewRateLimitKey());

        Assert.Equal(HttpStatusCode.OK, loginResponse.StatusCode);
        var expiresAtUtc = GetCookieExpiresAt(loginResponse, "remodul_web_session");
        var lifetime = expiresAtUtc - beforeLoginUtc;

        Assert.InRange(lifetime, TimeSpan.FromDays(13), TimeSpan.FromDays(15));
    }

    [Fact]
    public async Task Browser_login_requires_surface_header()
    {
        using var client = CreateBrowserClient(defaultSurface: null);

        using var request = new HttpRequestMessage(HttpMethod.Post, "/api/auth/login")
        {
            Content = JsonContent.Create(new { login = "admin", password = "admin" }),
        };
        request.Headers.Add("X-Test-RateLimit-Key", NewRateLimitKey());

        var response = await client.SendAsync(request);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<ErrorCodeResponse>();
        Assert.NotNull(payload);
        Assert.Equal("BROWSER_SURFACE_REQUIRED", payload.Code);
    }

    [Fact]
    public async Task Browser_login_rejects_unknown_surface_header()
    {
        using var client = CreateBrowserClient(defaultSurface: null);

        using var request = new HttpRequestMessage(HttpMethod.Post, "/api/auth/login")
        {
            Content = JsonContent.Create(new { login = "admin", password = "admin" }),
        };
        request.Headers.Add("X-Test-RateLimit-Key", NewRateLimitKey());
        request.Headers.Add(BrowserSurfaceHeaderName, "legacy");

        var response = await client.SendAsync(request);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<ErrorCodeResponse>();
        Assert.NotNull(payload);
        Assert.Equal("BROWSER_SURFACE_REQUIRED", payload.Code);
    }

    [Fact]
    public async Task Web_and_pwa_logins_keep_independent_browser_sessions_on_same_host()
    {
        var coordinator = await CreateOrdersActor("Koordynator");
        var worker = await CreateOrdersActor("Pracownik");
        using var client = CreateBrowserClient(defaultSurface: null);

        var webLogin = await PostLogin(client, coordinator.Login, coordinator.Password, NewRateLimitKey(), BrowserTestSurface.Web);
        Assert.Equal(HttpStatusCode.OK, webLogin.StatusCode);
        AssertLoginIssuedSessionCookies(webLogin, BrowserTestSurface.Web);

        var webMeBeforePwaLogin = await GetMe(client, BrowserTestSurface.Web);
        Assert.Equal(HttpStatusCode.OK, webMeBeforePwaLogin.StatusCode);
        var webMeBeforePayload = await webMeBeforePwaLogin.Content.ReadFromJsonAsync<MeResponse>();
        Assert.NotNull(webMeBeforePayload);
        Assert.Equal(coordinator.AccountId, webMeBeforePayload.AccountId);
        Assert.Equal("Koordynator", webMeBeforePayload.OrdersRole);

        var pwaLogin = await PostLogin(client, worker.Login, worker.Password, NewRateLimitKey(), BrowserTestSurface.Pwa);
        Assert.Equal(HttpStatusCode.OK, pwaLogin.StatusCode);
        AssertLoginIssuedSessionCookies(pwaLogin, BrowserTestSurface.Pwa);

        var webMeAfterPwaLogin = await GetMe(client, BrowserTestSurface.Web);
        Assert.Equal(HttpStatusCode.OK, webMeAfterPwaLogin.StatusCode);
        var webMeAfterPayload = await webMeAfterPwaLogin.Content.ReadFromJsonAsync<MeResponse>();
        Assert.NotNull(webMeAfterPayload);
        Assert.Equal(coordinator.AccountId, webMeAfterPayload.AccountId);
        Assert.Equal("Koordynator", webMeAfterPayload.OrdersRole);

        var pwaMe = await GetMe(client, BrowserTestSurface.Pwa);
        Assert.Equal(HttpStatusCode.OK, pwaMe.StatusCode);
        var pwaMePayload = await pwaMe.Content.ReadFromJsonAsync<MeResponse>();
        Assert.NotNull(pwaMePayload);
        Assert.Equal(worker.AccountId, pwaMePayload.AccountId);
        Assert.Equal("Pracownik", pwaMePayload.OrdersRole);
    }

    [Fact]
    public async Task Logout_clears_only_the_current_browser_surface_session()
    {
        var coordinator = await CreateOrdersActor("Koordynator");
        var worker = await CreateOrdersActor("Pracownik");
        using var client = CreateBrowserClient(defaultSurface: null);

        var webLogin = await PostLogin(client, coordinator.Login, coordinator.Password, NewRateLimitKey(), BrowserTestSurface.Web);
        Assert.Equal(HttpStatusCode.OK, webLogin.StatusCode);
        var pwaLogin = await PostLogin(client, worker.Login, worker.Password, NewRateLimitKey(), BrowserTestSurface.Pwa);
        Assert.Equal(HttpStatusCode.OK, pwaLogin.StatusCode);

        var webCsrfToken = await GetCsrfToken(client, BrowserTestSurface.Web);
        using var logoutRequest = CreateSurfaceRequest(HttpMethod.Post, "/api/auth/logout", BrowserTestSurface.Web);
        logoutRequest.Headers.Add("X-CSRF-Token", webCsrfToken);
        var logoutResponse = await client.SendAsync(logoutRequest);

        Assert.Equal(HttpStatusCode.NoContent, logoutResponse.StatusCode);
        AssertCookieCleared(logoutResponse, "remodul_web_session");
        AssertCookieCleared(logoutResponse, "remodul_web_csrf");

        var webMe = await GetMe(client, BrowserTestSurface.Web);
        Assert.Equal(HttpStatusCode.Unauthorized, webMe.StatusCode);

        var pwaMe = await GetMe(client, BrowserTestSurface.Pwa);
        Assert.Equal(HttpStatusCode.OK, pwaMe.StatusCode);
        var pwaMePayload = await pwaMe.Content.ReadFromJsonAsync<MeResponse>();
        Assert.NotNull(pwaMePayload);
        Assert.Equal(worker.AccountId, pwaMePayload.AccountId);
    }

    [Fact]
    public async Task Deactivated_account_login_matches_missing_account_failure()
    {
        var suffix = Guid.NewGuid().ToString("N");
        var login = $"deactivated_client_{suffix}";
        var missingLogin = $"missing_client_{suffix}";
        var password = "pass123";

        await using (var scope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
            var passwordHasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher>();

            db.Set<AccountEntity>().Add(new AccountEntity
            {
                Id = Guid.NewGuid(),
                CompanyName = "Client ABC",
                Login = login,
                PasswordHash = passwordHasher.HashPassword(password),
                Role = AccountRole.Client,
                Status = AccountStatus.Deactivated,
            });

            await db.SaveChangesAsync();
        }

        var deactivatedResponse = await PostLogin(login, password, NewRateLimitKey());
        var missingResponse = await PostLogin(missingLogin, password, NewRateLimitKey());

        Assert.Equal(missingResponse.StatusCode, deactivatedResponse.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, deactivatedResponse.StatusCode);

        var deactivatedPayload = await deactivatedResponse.Content.ReadFromJsonAsync<ErrorCodeResponse>();
        var missingPayload = await missingResponse.Content.ReadFromJsonAsync<ErrorCodeResponse>();
        Assert.NotNull(deactivatedPayload);
        Assert.NotNull(missingPayload);
        Assert.Equal(missingPayload.Code, deactivatedPayload.Code);
        Assert.Equal("INVALID_CREDENTIALS", deactivatedPayload.Code);
    }

    [Fact]
    public async Task Repeated_invalid_login_attempts_temporarily_lock_account_login()
    {
        var login = $"locked_{Guid.NewGuid():N}";
        var password = "pass123";
        var rateLimitKey = NewRateLimitKey();

        await using (var scope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
            var passwordHasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher>();

            db.Set<AccountEntity>().Add(new AccountEntity
            {
                Id = Guid.NewGuid(),
                CompanyName = "Client Lockout",
                Login = login,
                PasswordHash = passwordHasher.HashPassword(password),
                Role = AccountRole.Client,
                Status = AccountStatus.Active,
            });

            await db.SaveChangesAsync();
        }

        for (var attempt = 0; attempt < 30; attempt++)
        {
            var invalidResponse = await PostLogin(login, "wrong-pass", rateLimitKey);
            Assert.Equal(HttpStatusCode.Unauthorized, invalidResponse.StatusCode);
        }

        var lockedResponse = await PostLogin(login, password, rateLimitKey);

        Assert.Equal((HttpStatusCode)429, lockedResponse.StatusCode);

        var payload = await lockedResponse.Content.ReadFromJsonAsync<ErrorCodeResponse>();
        Assert.NotNull(payload);
        Assert.Equal("LOGIN_TEMPORARILY_LOCKED", payload.Code);
    }

    [Fact]
    public async Task Login_endpoint_rate_limits_burst_attempts_from_same_ip()
    {
        var rateLimitKey = NewRateLimitKey();

        for (var attempt = 0; attempt < 100; attempt++)
        {
            var response = await PostLogin($"rate_limit_{attempt}_{Guid.NewGuid():N}", "definitely-invalid-password", rateLimitKey);

            Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        }

        var throttled = await PostLogin($"rate_limit_final_{Guid.NewGuid():N}", "definitely-invalid-password", rateLimitKey);

        Assert.Equal((HttpStatusCode)429, throttled.StatusCode);

        var payload = await throttled.Content.ReadFromJsonAsync<ErrorCodeResponse>();
        Assert.NotNull(payload);
        Assert.Equal("RATE_LIMITED", payload.Code);
    }

    [Fact]
    public async Task Logout_revokes_browser_session_and_clears_cookie()
    {
        using var client = CreateBrowserClient();
        var loginResponse = await PostLogin(client, "admin", "admin", NewRateLimitKey());

        Assert.Equal(HttpStatusCode.OK, loginResponse.StatusCode);
        var csrfToken = await GetCsrfToken(client);

        using var logoutRequest = new HttpRequestMessage(HttpMethod.Post, "/api/auth/logout");
        logoutRequest.Headers.Add("X-CSRF-Token", csrfToken);
        var logoutResponse = await client.SendAsync(logoutRequest);

        Assert.Equal(HttpStatusCode.NoContent, logoutResponse.StatusCode);
        AssertCookieCleared(logoutResponse, "remodul_web_session");

        var meResponse = await client.GetAsync("/api/auth/me");
        Assert.Equal(HttpStatusCode.Unauthorized, meResponse.StatusCode);
    }

    [Fact]
    public async Task Cookie_session_mutations_require_csrf_token()
    {
        using var client = CreateBrowserClient();
        var loginResponse = await PostLogin(client, "admin", "admin", NewRateLimitKey());
        Assert.Equal(HttpStatusCode.OK, loginResponse.StatusCode);

        var missingCsrf = await client.PostAsync("/api/auth/logout", content: null);

        Assert.Equal(HttpStatusCode.Forbidden, missingCsrf.StatusCode);
        var payload = await missingCsrf.Content.ReadFromJsonAsync<ErrorCodeResponse>();
        Assert.NotNull(payload);
        Assert.Equal("CSRF_INVALID", payload.Code);
    }

    [Fact]
    public async Task Signalr_negotiate_uses_cookie_session_without_csrf_token()
    {
        var accountId = Guid.NewGuid();
        var tenantAccountId = Guid.NewGuid();
        var login = $"signalr_actor_{Guid.NewGuid():N}";
        var password = "pass123";

        await using (var scope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
            var passwordHasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher>();

            db.Set<AccountEntity>().AddRange(
                new AccountEntity
                {
                    Id = tenantAccountId,
                    CompanyName = "SignalR Tenant",
                    Login = $"signalr_tenant_{Guid.NewGuid():N}",
                    PasswordHash = passwordHasher.HashPassword("tenant-pass"),
                    AccountKind = AccountKind.TenantOwner,
                    Role = AccountRole.Contractor,
                    Status = AccountStatus.Active,
                },
                new AccountEntity
                {
                    Id = accountId,
                    CompanyName = "SignalR Actor",
                    Login = login,
                    PasswordHash = passwordHasher.HashPassword(password),
                    AccountKind = AccountKind.OrdersActor,
                    Role = AccountRole.Contractor,
                    Status = AccountStatus.Active,
                });

            db.Set<OrderV2ActorProfileEntity>().Add(new OrderV2ActorProfileEntity
            {
                AccountId = accountId,
                TenantAccountId = tenantAccountId,
                OrdersRole = "Koordynator",
                IsActive = true,
                CreatedAt = DateTimeOffset.UtcNow,
            });

            await db.SaveChangesAsync();
        }

        using var client = CreateBrowserClient();
        var loginResponse = await PostLogin(client, login, password, NewRateLimitKey());
        Assert.Equal(HttpStatusCode.OK, loginResponse.StatusCode);

        var response = await client.PostAsync("/hubs/orders-v2/negotiate?negotiateVersion=1", content: null);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Fact]
    public async Task Missing_cookie_session_returns_auth_invalid()
    {
        var response = await _fixture.Client.GetAsync("/api/auth/me");

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);

        var payload = await response.Content.ReadFromJsonAsync<ErrorCodeResponse>();
        Assert.NotNull(payload);
        Assert.Equal("AUTH_INVALID", payload.Code);
    }

    [Fact]
    public async Task Test_auth_token_endpoint_is_unavailable_and_does_not_issue_token()
    {
        var response = await _fixture.Client.PostAsJsonAsync(
            "/api/test/auth/token",
            new { login = "admin", password = "admin" });

        Assert.NotEqual(HttpStatusCode.OK, response.StatusCode);
        var body = await response.Content.ReadAsStringAsync();
        Assert.DoesNotContain("token", body, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task Expired_cookie_session_returns_auth_invalid()
    {
        _fixture.Factory.TimeProvider.SetUtcNow(new DateTimeOffset(2026, 5, 1, 8, 0, 0, TimeSpan.Zero));
        try
        {
            using var client = CreateBrowserClient();
            var loginResponse = await PostLogin(client, "admin", "admin", NewRateLimitKey());
            Assert.Equal(HttpStatusCode.OK, loginResponse.StatusCode);

            _fixture.Factory.TimeProvider.SetUtcNow(new DateTimeOffset(2026, 5, 16, 8, 0, 0, TimeSpan.Zero));

            var response = await client.GetAsync("/api/auth/me");

            Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);

            var payload = await response.Content.ReadFromJsonAsync<ErrorCodeResponse>();
            Assert.NotNull(payload);
            Assert.Equal("AUTH_INVALID", payload.Code);
        }
        finally
        {
            _fixture.Factory.TimeProvider.SetUtcNow(null);
        }
    }

    [Fact]
    public async Task Valid_non_admin_session_returns_not_authorized_for_admin_endpoint()
    {
        var login = $"client_{Guid.NewGuid():N}";
        var password = "pass123";
        var rateLimitKey = NewRateLimitKey();

        await using (var scope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
            var passwordHasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher>();

            db.Set<AccountEntity>().Add(new AccountEntity
            {
                Id = Guid.NewGuid(),
                CompanyName = "Client ABC",
                Login = login,
                PasswordHash = passwordHasher.HashPassword(password),
                AccountKind = AccountKind.TenantOwner,
                Role = AccountRole.Client,
                Status = AccountStatus.Active,
            });

            await db.SaveChangesAsync();
        }

        using var client = CreateBrowserClient();
        var loginResponse = await PostLogin(client, login, password, rateLimitKey);
        Assert.Equal(HttpStatusCode.OK, loginResponse.StatusCode);
        var loginPayload = await loginResponse.Content.ReadFromJsonAsync<LoginResponse>();
        Assert.NotNull(loginPayload);

        var response = await client.GetAsync("/api/admin/accounts");

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);

        var payload = await response.Content.ReadFromJsonAsync<ErrorCodeResponse>();
        Assert.NotNull(payload);
        Assert.Equal("NOT_AUTHORIZED", payload.Code);
    }

    [Fact]
    public async Task Contractor_owner_login_and_me_expose_tenant_owner_account_kind_and_tenant_dashboard_role()
    {
        var login = $"contractor_owner_{Guid.NewGuid():N}";
        var password = "pass123";
        var rateLimitKey = NewRateLimitKey();

        await using (var scope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
            var passwordHasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher>();

            db.Set<AccountEntity>().Add(new AccountEntity
            {
                Id = Guid.NewGuid(),
                CompanyName = "Owner Contractor",
                Login = login,
                PasswordHash = passwordHasher.HashPassword(password),
                AccountKind = AccountKind.TenantOwner,
                Role = AccountRole.Contractor,
                Status = AccountStatus.Active,
            });

            await db.SaveChangesAsync();
        }

        using var client = CreateBrowserClient();
        var loginResponse = await PostLogin(client, login, password, rateLimitKey);
        Assert.Equal(HttpStatusCode.OK, loginResponse.StatusCode);

        var loginPayload = await loginResponse.Content.ReadFromJsonAsync<LoginResponse>();
        Assert.NotNull(loginPayload);
        Assert.Equal("TenantOwner", loginPayload.AccountKind);
        Assert.Equal("Wykonawca", loginPayload.OrdersRole);

        var meResponse = await client.GetAsync("/api/auth/me");
        Assert.Equal(HttpStatusCode.OK, meResponse.StatusCode);

        var mePayload = await meResponse.Content.ReadFromJsonAsync<MeResponse>();
        Assert.NotNull(mePayload);
        Assert.Equal("TenantOwner", mePayload.AccountKind);
        Assert.Equal("Wykonawca", mePayload.OrdersRole);
    }

    [Fact]
    public async Task Coordinator_login_and_me_expose_orders_actor_account_kind_and_orders_role()
    {
        var accountId = Guid.NewGuid();
        var tenantAccountId = Guid.NewGuid();
        var login = $"coordinator_{Guid.NewGuid():N}";
        var password = "pass123";
        var rateLimitKey = NewRateLimitKey();

        await using (var scope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
            var passwordHasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher>();

            db.Set<AccountEntity>().AddRange(
                new AccountEntity
                {
                    Id = tenantAccountId,
                    CompanyName = "Main Contractor",
                    Login = $"tenant_{Guid.NewGuid():N}",
                    PasswordHash = passwordHasher.HashPassword("tenant-pass"),
                    AccountKind = AccountKind.TenantOwner,
                    Role = AccountRole.Contractor,
                    Status = AccountStatus.Active,
                },
                new AccountEntity
                {
                    Id = accountId,
                    CompanyName = "Coordinator Account",
                    Login = login,
                    PasswordHash = passwordHasher.HashPassword(password),
                    AccountKind = AccountKind.OrdersActor,
                    Role = AccountRole.Contractor,
                    Status = AccountStatus.Active,
                });

            db.Set<OrderV2ActorProfileEntity>().Add(new OrderV2ActorProfileEntity
            {
                AccountId = accountId,
                TenantAccountId = tenantAccountId,
                OrdersRole = "Koordynator",
                FirstName = "Kamil",
                LastName = "Koordynator",
                Email = login,
                IsActive = true,
                CreatedAt = DateTimeOffset.UtcNow,
            });

            await db.SaveChangesAsync();
        }

        using var client = CreateBrowserClient();
        var loginResponse = await PostLogin(client, login, password, rateLimitKey);
        Assert.Equal(HttpStatusCode.OK, loginResponse.StatusCode);

        var loginPayload = await loginResponse.Content.ReadFromJsonAsync<LoginResponse>();
        Assert.NotNull(loginPayload);
        Assert.Equal("OrdersActor", loginPayload.AccountKind);
        Assert.Equal("Koordynator", loginPayload.OrdersRole);
        Assert.Equal(tenantAccountId, loginPayload.TenantAccountId);
        Assert.Equal("Coordinator Account", loginPayload.CompanyName);
        Assert.Equal("Kamil Koordynator", loginPayload.DisplayName);

        var meResponse = await client.GetAsync("/api/auth/me");
        Assert.Equal(HttpStatusCode.OK, meResponse.StatusCode);

        var mePayload = await meResponse.Content.ReadFromJsonAsync<MeResponse>();
        Assert.NotNull(mePayload);
        Assert.Equal("OrdersActor", mePayload.AccountKind);
        Assert.Equal("Koordynator", mePayload.OrdersRole);
        Assert.Equal(tenantAccountId, mePayload.TenantAccountId);
        Assert.Equal("Coordinator Account", mePayload.CompanyName);
        Assert.Equal("Kamil Koordynator", mePayload.DisplayName);
    }

    [Fact]
    public async Task Orders_actor_without_active_profile_cannot_login()
    {
        var accountId = Guid.NewGuid();
        var tenantAccountId = Guid.NewGuid();
        var login = $"invalid_actor_{Guid.NewGuid():N}";
        var password = "pass123";
        var rateLimitKey = NewRateLimitKey();

        await using (var scope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
            var passwordHasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher>();

            db.Set<AccountEntity>().AddRange(
                new AccountEntity
                {
                    Id = tenantAccountId,
                    CompanyName = "Tenant Contractor",
                    Login = $"tenant_{Guid.NewGuid():N}",
                    PasswordHash = passwordHasher.HashPassword("tenant-pass"),
                    AccountKind = AccountKind.TenantOwner,
                    Role = AccountRole.Contractor,
                    Status = AccountStatus.Active,
                },
                new AccountEntity
                {
                    Id = accountId,
                    CompanyName = "Invalid Actor",
                    Login = login,
                    PasswordHash = passwordHasher.HashPassword(password),
                    AccountKind = AccountKind.OrdersActor,
                    Role = AccountRole.Contractor,
                    Status = AccountStatus.Active,
                });

            db.Set<OrderV2ActorProfileEntity>().Add(new OrderV2ActorProfileEntity
            {
                AccountId = accountId,
                TenantAccountId = tenantAccountId,
                OrdersRole = "Koordynator",
                IsActive = false,
                CreatedAt = DateTimeOffset.UtcNow,
            });

            await db.SaveChangesAsync();
        }

        var loginResponse = await PostLogin(login, password, rateLimitKey);
        Assert.Equal(HttpStatusCode.Unauthorized, loginResponse.StatusCode);

        var payload = await loginResponse.Content.ReadFromJsonAsync<ErrorCodeResponse>();
        Assert.NotNull(payload);
        Assert.Equal("ORDERS_ACTOR_PROFILE_INVALID", payload.Code);
    }

    [Fact]
    public async Task Orders_actor_without_active_profile_cannot_restore_session_via_me()
    {
        var accountId = Guid.NewGuid();
        var tenantAccountId = Guid.NewGuid();
        var login = $"broken_actor_{Guid.NewGuid():N}";
        var password = "pass123";

        await using (var scope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
            var passwordHasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher>();

            db.Set<AccountEntity>().AddRange(
                new AccountEntity
                {
                    Id = tenantAccountId,
                    CompanyName = "Tenant Contractor",
                    Login = $"tenant_{Guid.NewGuid():N}",
                    PasswordHash = passwordHasher.HashPassword("tenant-pass"),
                    AccountKind = AccountKind.TenantOwner,
                    Role = AccountRole.Contractor,
                    Status = AccountStatus.Active,
                },
                new AccountEntity
                {
                    Id = accountId,
                    CompanyName = "Broken Actor",
                    Login = login,
                    PasswordHash = passwordHasher.HashPassword(password),
                    AccountKind = AccountKind.OrdersActor,
                    Role = AccountRole.Contractor,
                    Status = AccountStatus.Active,
                });

            db.Set<OrderV2ActorProfileEntity>().Add(new OrderV2ActorProfileEntity
            {
                AccountId = accountId,
                TenantAccountId = tenantAccountId,
                OrdersRole = "Specjalista",
                IsActive = true,
                CreatedAt = DateTimeOffset.UtcNow,
            });

            await db.SaveChangesAsync();
        }

        using var client = CreateBrowserClient();
        var loginResponse = await PostLogin(client, login, password, NewRateLimitKey());
        Assert.Equal(HttpStatusCode.OK, loginResponse.StatusCode);

        await using (var scope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
            var profile = await db.Set<OrderV2ActorProfileEntity>().SingleAsync(x => x.AccountId == accountId);
            profile.IsActive = false;
            await db.SaveChangesAsync();
        }

        var response = await client.GetAsync("/api/auth/me");

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);

        var payload = await response.Content.ReadFromJsonAsync<ErrorCodeResponse>();
        Assert.NotNull(payload);
        Assert.Equal("ORDERS_ACTOR_PROFILE_INVALID", payload.Code);
    }

    [Fact]
    public async Task Orders_api_does_not_flatten_orders_actor_without_active_profile_to_tenant_owner_permissions()
    {
        var accountId = Guid.NewGuid();
        var tenantAccountId = Guid.NewGuid();
        var login = $"broken_actor_{Guid.NewGuid():N}";
        var password = "pass123";

        await using (var scope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
            var passwordHasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher>();

            db.Set<AccountEntity>().AddRange(
                new AccountEntity
                {
                    Id = tenantAccountId,
                    CompanyName = "Tenant Contractor",
                    Login = $"tenant_{Guid.NewGuid():N}",
                    PasswordHash = passwordHasher.HashPassword("tenant-pass"),
                    AccountKind = AccountKind.TenantOwner,
                    Role = AccountRole.Contractor,
                    Status = AccountStatus.Active,
                },
                new AccountEntity
                {
                    Id = accountId,
                    CompanyName = "Broken Actor",
                    Login = login,
                    PasswordHash = passwordHasher.HashPassword(password),
                    AccountKind = AccountKind.OrdersActor,
                    Role = AccountRole.Contractor,
                    Status = AccountStatus.Active,
                });

            db.Set<OrderV2ActorProfileEntity>().Add(new OrderV2ActorProfileEntity
            {
                AccountId = accountId,
                TenantAccountId = tenantAccountId,
                OrdersRole = "Koordynator",
                IsActive = true,
                CreatedAt = DateTimeOffset.UtcNow,
            });

            await db.SaveChangesAsync();
        }

        using var client = CreateBrowserClient();
        var loginResponse = await PostLogin(client, login, password, NewRateLimitKey());
        Assert.Equal(HttpStatusCode.OK, loginResponse.StatusCode);

        await using (var scope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
            var profile = await db.Set<OrderV2ActorProfileEntity>().SingleAsync(x => x.AccountId == accountId);
            profile.IsActive = false;
            await db.SaveChangesAsync();
        }

        var response = await client.GetAsync("/api/orders-v2/orders");

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);

        var payload = await response.Content.ReadFromJsonAsync<ErrorCodeResponse>();
        Assert.NotNull(payload);
        Assert.Equal("PERMISSION_DENIED", payload.Code);
    }

    private async Task<OrdersActorFixture> CreateOrdersActor(string ordersRole)
    {
        var accountId = Guid.NewGuid();
        var tenantAccountId = Guid.NewGuid();
        var suffix = Guid.NewGuid().ToString("N");
        var login = $"{ordersRole.ToLowerInvariant()}_{suffix}@example.com";
        const string password = "pass123";

        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
        var passwordHasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher>();

        db.Set<AccountEntity>().AddRange(
            new AccountEntity
            {
                Id = tenantAccountId,
                CompanyName = $"Tenant {ordersRole}",
                Login = $"tenant_{suffix}",
                PasswordHash = passwordHasher.HashPassword("tenant-pass"),
                AccountKind = AccountKind.TenantOwner,
                Role = AccountRole.Contractor,
                Status = AccountStatus.Active,
            },
            new AccountEntity
            {
                Id = accountId,
                CompanyName = $"{ordersRole} Account",
                Login = login,
                PasswordHash = passwordHasher.HashPassword(password),
                AccountKind = AccountKind.OrdersActor,
                Role = AccountRole.Contractor,
                Status = AccountStatus.Active,
            });

        db.Set<OrderV2ActorProfileEntity>().Add(new OrderV2ActorProfileEntity
        {
            AccountId = accountId,
            TenantAccountId = tenantAccountId,
            OrdersRole = ordersRole,
            IsActive = true,
            CreatedAt = DateTimeOffset.UtcNow,
        });

        await db.SaveChangesAsync();

        return new OrdersActorFixture(accountId, login, password);
    }

    private async Task<HttpResponseMessage> PostLogin(string login, string password, string rateLimitKey)
        => await PostLogin(_fixture.Client, login, password, rateLimitKey, BrowserTestSurface.Web);

    private static async Task<HttpResponseMessage> PostLogin(HttpClient client, string login, string password, string rateLimitKey)
        => await PostLogin(client, login, password, rateLimitKey, BrowserTestSurface.Web);

    private static async Task<HttpResponseMessage> PostLogin(
        HttpClient client,
        string login,
        string password,
        string rateLimitKey,
        BrowserTestSurface surface)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, "/api/auth/login")
        {
            Content = JsonContent.Create(new { login, password }),
        };
        request.Headers.Add("X-Test-RateLimit-Key", rateLimitKey);
        AddSurfaceHeaderIfMissing(client, request, surface);
        return await client.SendAsync(request);
    }

    private HttpClient CreateBrowserClient(BrowserTestSurface? defaultSurface = BrowserTestSurface.Web)
    {
        var client = _fixture.Factory.CreateClient(new WebApplicationFactoryClientOptions { HandleCookies = true });
        if (defaultSurface is { } surface)
        {
            client.DefaultRequestHeaders.Add(BrowserSurfaceHeaderName, ToHeaderValue(surface));
        }

        return client;
    }

    private RemodulApiFactory CreateProductionFactory()
        => new(
            _fixture.ConnectionString,
            Environments.Production,
            new Dictionary<string, string?>
            {
                ["AllowedHosts"] = "localhost;example-portfolio.web.app",
                ["Seed:AutoSeedAdmin"] = "false",
                ["Security:AllowUnsafeDefaultsInProduction"] = "false",
                ["Cors:EnableFrontendCors"] = "false",
            });

    private static HttpClient CreateProductionBrowserClient(RemodulApiFactory factory)
        => factory.CreateClient(new WebApplicationFactoryClientOptions
        {
            BaseAddress = new Uri("https://localhost"),
            HandleCookies = false,
        });

    private static HttpRequestMessage CreateSurfaceRequest(HttpMethod method, string requestUri, BrowserTestSurface surface)
    {
        var request = new HttpRequestMessage(method, requestUri);
        request.Headers.Add(BrowserSurfaceHeaderName, ToHeaderValue(surface));
        return request;
    }

    private static async Task<HttpResponseMessage> GetMe(HttpClient client, BrowserTestSurface surface)
    {
        using var request = CreateSurfaceRequest(HttpMethod.Get, "/api/auth/me", surface);
        return await client.SendAsync(request);
    }

    private static void AddSurfaceHeaderIfMissing(HttpClient client, HttpRequestMessage request, BrowserTestSurface surface)
    {
        if (client.DefaultRequestHeaders.Contains(BrowserSurfaceHeaderName) || request.Headers.Contains(BrowserSurfaceHeaderName))
            return;

        request.Headers.Add(BrowserSurfaceHeaderName, ToHeaderValue(surface));
    }

    private static string ToHeaderValue(BrowserTestSurface surface)
        => surface switch
        {
            BrowserTestSurface.Web => "web",
            BrowserTestSurface.Pwa => "pwa",
            _ => throw new ArgumentOutOfRangeException(nameof(surface), surface, null),
        };

    private static string GetSessionCookieName(BrowserTestSurface surface)
        => surface switch
        {
            BrowserTestSurface.Web => "remodul_web_session",
            BrowserTestSurface.Pwa => "remodul_pwa_session",
            _ => throw new ArgumentOutOfRangeException(nameof(surface), surface, null),
        };

    private static string GetCsrfCookieName(BrowserTestSurface surface)
        => surface switch
        {
            BrowserTestSurface.Web => "remodul_web_csrf",
            BrowserTestSurface.Pwa => "remodul_pwa_csrf",
            _ => throw new ArgumentOutOfRangeException(nameof(surface), surface, null),
        };

    private static void AssertLoginIssuedSessionCookies(HttpResponseMessage response, BrowserTestSurface surface)
    {
        Assert.True(response.Headers.TryGetValues("Set-Cookie", out var setCookieHeaders));
        var cookies = setCookieHeaders.ToArray();
        var sessionCookieName = GetSessionCookieName(surface);
        var csrfCookieName = GetCsrfCookieName(surface);

        Assert.Contains(cookies, cookie => cookie.StartsWith($"{sessionCookieName}=", StringComparison.Ordinal)
            && cookie.Contains("httponly", StringComparison.OrdinalIgnoreCase)
            && cookie.Contains("samesite=lax", StringComparison.OrdinalIgnoreCase));
        Assert.Contains(cookies, cookie => cookie.StartsWith($"{csrfCookieName}=", StringComparison.Ordinal)
            && cookie.Contains("samesite=lax", StringComparison.OrdinalIgnoreCase)
            && !cookie.Contains("httponly", StringComparison.OrdinalIgnoreCase));
    }

    private static void AssertLoginIssuedProductionSessionCookie(HttpResponseMessage response)
    {
        Assert.True(response.Headers.TryGetValues("Set-Cookie", out var setCookieHeaders));
        var cookies = setCookieHeaders.ToArray();

        Assert.Contains(cookies, cookie => cookie.StartsWith("__session=", StringComparison.Ordinal)
            && cookie.Contains("httponly", StringComparison.OrdinalIgnoreCase)
            && cookie.Contains("secure", StringComparison.OrdinalIgnoreCase)
            && cookie.Contains("samesite=lax", StringComparison.OrdinalIgnoreCase));
        Assert.DoesNotContain(cookies, cookie => cookie.StartsWith("__Host-remodul_web_session=", StringComparison.Ordinal));
    }

    private static void AssertCookieCleared(HttpResponseMessage response, string cookieName)
    {
        Assert.True(response.Headers.TryGetValues("Set-Cookie", out var setCookieHeaders));
        Assert.Contains(setCookieHeaders, cookie => cookie.StartsWith($"{cookieName}=", StringComparison.Ordinal)
            && cookie.Contains("expires=", StringComparison.OrdinalIgnoreCase));
    }

    private static DateTimeOffset GetCookieExpiresAt(HttpResponseMessage response, string cookieName)
    {
        Assert.True(response.Headers.TryGetValues("Set-Cookie", out var setCookieHeaders));
        var sessionCookie = Assert.Single(
            setCookieHeaders,
            cookie => cookie.StartsWith($"{cookieName}=", StringComparison.Ordinal));
        var expiresPart = sessionCookie
            .Split(';', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries)
            .Single(part => part.StartsWith("expires=", StringComparison.OrdinalIgnoreCase))
            ["expires=".Length..];

        Assert.True(
            DateTimeOffset.TryParse(
                expiresPart,
                CultureInfo.InvariantCulture,
                DateTimeStyles.AssumeUniversal | DateTimeStyles.AdjustToUniversal,
                out var expiresAtUtc));

        return expiresAtUtc;
    }

    private static string GetSetCookieValue(HttpResponseMessage response, string cookieName)
    {
        Assert.True(response.Headers.TryGetValues("Set-Cookie", out var setCookieHeaders));
        var cookieHeader = Assert.Single(
            setCookieHeaders,
            cookie => cookie.StartsWith($"{cookieName}=", StringComparison.Ordinal));
        var firstPart = cookieHeader.Split(';', 2)[0];
        return firstPart[(cookieName.Length + 1)..];
    }

    private static async Task<string> GetCsrfToken(HttpClient client)
        => await GetCsrfToken(client, BrowserTestSurface.Web);

    private static async Task<string> GetCsrfToken(HttpClient client, BrowserTestSurface surface)
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, "/api/auth/csrf");
        AddSurfaceHeaderIfMissing(client, request, surface);
        var response = await client.SendAsync(request);
        response.EnsureSuccessStatusCode();

        var payload = await response.Content.ReadFromJsonAsync<CsrfResponse>();
        Assert.NotNull(payload);
        Assert.False(string.IsNullOrWhiteSpace(payload.CsrfToken));
        return payload.CsrfToken;
    }

    private static string NewRateLimitKey()
        => $"auth-tests-{Guid.NewGuid():N}";

    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);
    private const string BrowserSurfaceHeaderName = "X-Remodul-Surface";

    private enum BrowserTestSurface
    {
        Web,
        Pwa,
    }

    private sealed record OrdersActorFixture(Guid AccountId, string Login, string Password);
    private sealed record LoginResponse(string Role, string AccountKind, Guid AccountId, Guid TenantAccountId, string? OrdersRole, string CompanyName, string? DisplayName);
    private sealed record MeResponse(Guid AccountId, string Role, string AccountKind, Guid TenantAccountId, string? OrdersRole, string CompanyName, string? DisplayName);
    private sealed record CsrfResponse(string CsrfToken);
    private sealed record ErrorCodeResponse(string Code);
}
