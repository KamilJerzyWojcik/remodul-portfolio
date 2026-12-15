using System.Net;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Remodul.Api.Infrastructure.Persistence;
using Remodul.Iam.Application.Ports;
using Remodul.Iam.Domain;
using Remodul.Iam.Infrastructure;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Api.IntegrationTests;

public sealed class ErrorModelTests(PostgresDatabaseFixture fixture) : IClassFixture<PostgresDatabaseFixture>
{
    private readonly PostgresDatabaseFixture _fixture = fixture;

    [Fact]
    public async Task Login_invalid_credentials_returns_consistent_error_shape()
    {
        var response = await PostLogin("admin", "wrong_password");

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);

        var payload = await response.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("INVALID_CREDENTIALS", payload.Code);
        Assert.False(string.IsNullOrWhiteSpace(payload.Message));
        Assert.NotNull(payload.FieldErrors);
        Assert.Empty(payload.FieldErrors);
    }

    [Fact]
    public async Task Validation_errors_include_field_errors()
    {
        var suffix = Guid.NewGuid().ToString("N")[..8];
        var contractorLogin = $"wykonawca_{suffix}";
        var coordinatorLogin = $"koordynator_{suffix}";

        var seedResponse = await _fixture.Client.PostAsJsonAsync("/api/test/seed", new
        {
            accounts = new object[]
            {
                new { companyName = "Wykonawca XYZ", login = contractorLogin, password = "HASLO1", role = "Contractor", status = "Active" },
                new { companyName = "Wykonawca XYZ", login = coordinatorLogin, password = "HASLO2", role = "Contractor", status = "Active" },
            },
            ordersV2Profiles = new object[]
            {
                new { login = coordinatorLogin, ordersRole = "Koordynator", tenantLogin = contractorLogin },
            },
        });
        Assert.Equal(HttpStatusCode.NoContent, seedResponse.StatusCode);

        var contractorToken = await Login(coordinatorLogin, "HASLO2");
        using var contractorClient = CreateAuthedClient(contractorToken);

        var response = await contractorClient.GetAsync("/api/contractor/foremen/availability?date=bad-date");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);

        var payload = await response.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("INVALID_DATE", payload.Code);
        Assert.False(string.IsNullOrWhiteSpace(payload.Message));
        Assert.NotNull(payload.FieldErrors);
        Assert.Contains(payload.FieldErrors, x => x.Field == "date");
    }

    [Fact]
    public async Task Conflict_errors_without_explicit_message_are_normalized_to_standard_shape()
    {
        var adminToken = await Login("admin", "admin");
        using var adminClient = CreateAuthedClient(adminToken);
        var login = $"dup_{Guid.NewGuid():N}";

        var first = await adminClient.PostAsJsonAsync("/api/admin/accounts", new
        {
            role = "Client",
            companyName = "A",
            login,
        });
        Assert.Equal(HttpStatusCode.OK, first.StatusCode);

        var second = await adminClient.PostAsJsonAsync("/api/admin/accounts", new
        {
            role = "Client",
            companyName = "B",
            login,
        });
        Assert.Equal(HttpStatusCode.Conflict, second.StatusCode);

        var payload = await second.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("LOGIN_ALREADY_EXISTS", payload.Code);
        Assert.Equal("LOGIN_ALREADY_EXISTS", payload.Message);
        Assert.NotNull(payload.FieldErrors);
        Assert.Empty(payload.FieldErrors);
    }

    [Fact]
    public async Task Missing_cookie_session_auth_error_uses_standard_envelope()
    {
        var response = await _fixture.Client.GetAsync("/api/auth/me");

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);

        var payload = await response.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("AUTH_INVALID", payload.Code);
        Assert.False(string.IsNullOrWhiteSpace(payload.Message));
        Assert.NotNull(payload.FieldErrors);
        Assert.Empty(payload.FieldErrors);
    }

    [Fact]
    public async Task Expired_cookie_session_auth_error_uses_standard_envelope()
    {
        _fixture.Factory.TimeProvider.SetUtcNow(new DateTimeOffset(2026, 5, 1, 8, 0, 0, TimeSpan.Zero));
        try
        {
            using var client = _fixture.Factory.CreateCookieSessionClient();
            var loginResponse = await client.PostAsJsonAsync("/api/auth/login", new { login = "admin", password = "admin" });
            loginResponse.EnsureSuccessStatusCode();

            _fixture.Factory.TimeProvider.SetUtcNow(new DateTimeOffset(2026, 5, 16, 8, 0, 0, TimeSpan.Zero));

            var response = await client.GetAsync("/api/auth/me");

            Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);

            var payload = await response.Content.ReadFromJsonAsync<ApiErrorResponse>();
            Assert.NotNull(payload);
            Assert.Equal("AUTH_INVALID", payload.Code);
            Assert.False(string.IsNullOrWhiteSpace(payload.Message));
            Assert.NotNull(payload.FieldErrors);
            Assert.Empty(payload.FieldErrors);
        }
        finally
        {
            _fixture.Factory.TimeProvider.SetUtcNow(null);
        }
    }

    [Fact]
    public async Task Forbidden_auth_error_uses_standard_envelope()
    {
        var login = $"client_{Guid.NewGuid():N}";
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
                AccountKind = AccountKind.TenantOwner,
                Role = AccountRole.Client,
                Status = AccountStatus.Active,
            });

            await db.SaveChangesAsync();
        }

        var clientToken = await Login(login, password);
        using var client = CreateAuthedClient(clientToken);

        var response = await client.GetAsync("/api/admin/accounts");

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);

        var payload = await response.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("NOT_AUTHORIZED", payload.Code);
        Assert.False(string.IsNullOrWhiteSpace(payload.Message));
        Assert.NotNull(payload.FieldErrors);
        Assert.Empty(payload.FieldErrors);
    }

    [Fact]
    public async Task Orders_actor_profile_invalid_uses_standard_envelope_for_login()
    {
        var accountId = Guid.NewGuid();
        var tenantAccountId = Guid.NewGuid();
        var login = $"invalid_actor_{Guid.NewGuid():N}";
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

        var response = await PostLogin(login, password);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);

        var payload = await response.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("ORDERS_ACTOR_PROFILE_INVALID", payload.Code);
        Assert.False(string.IsNullOrWhiteSpace(payload.Message));
        Assert.NotNull(payload.FieldErrors);
        Assert.Empty(payload.FieldErrors);
    }

    private async Task<HttpClient> Login(string login, string password)
    {
        var session = await _fixture.Factory.LoginAsCookieSession(login, password);
        return session.Client;
    }

    private async Task<HttpResponseMessage> PostLogin(string login, string password)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, "/api/auth/login")
        {
            Content = JsonContent.Create(new { login, password }),
        };
        request.Headers.Add("X-Test-RateLimit-Key", $"error-model-tests-{Guid.NewGuid():N}");
        return await _fixture.Client.SendAsync(request);
    }

    private static HttpClient CreateAuthedClient(HttpClient client) => client;

    private sealed record CreateAccountResponse(Guid AccountId, string GeneratedPassword);
    private sealed record ApiErrorResponse(string Code, string Message, List<ApiFieldErrorResponse> FieldErrors);
    private sealed record ApiFieldErrorResponse(string Field, string Message);
}
