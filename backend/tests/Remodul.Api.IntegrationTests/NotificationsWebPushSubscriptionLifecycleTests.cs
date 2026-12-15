using System.Net;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Remodul.Api.Infrastructure.Persistence;
using Remodul.Notifications.Infrastructure;

namespace Remodul.Api.IntegrationTests;

public sealed class NotificationsWebPushSubscriptionLifecycleTests(PostgresDatabaseFixture fixture) : IClassFixture<PostgresDatabaseFixture>
{
    private readonly PostgresDatabaseFixture _fixture = fixture;

    [Fact]
    public async Task Registering_second_installation_for_same_endpoint_deactivates_previous_and_dispatches_once()
    {
        await ResetNotificationsState();
        var endpoint = "https://push.example.test/subscriptions/shared";
        using var login = await LoginAsAdmin();

        await RegisterSubscription("install-old", endpoint, login.Client);
        await RegisterSubscription("install-new", endpoint, login.Client);

        var payload = await QueueAndDispatch("pwa-2026-04-21-1000-dedupe");

        Assert.Equal("Succeeded", payload.Status);
        Assert.Equal(1, payload.SentCount);
        Assert.Equal(0, payload.GoneCount);

        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
        var sender = scope.ServiceProvider.GetRequiredService<InMemoryWebPushDeliveryClient>();
        var oldSubscription = await db.Set<WebPushSubscriptionEntity>().SingleAsync(x => x.InstallationId == "install-old");
        var newSubscription = await db.Set<WebPushSubscriptionEntity>().SingleAsync(x => x.InstallationId == "install-new");

        Assert.False(oldSubscription.IsActive);
        Assert.NotNull(oldSubscription.DeactivatedAtUtc);
        Assert.True(newSubscription.IsActive);
        Assert.Null(newSubscription.DeactivatedAtUtc);
        Assert.Single(sender.Attempts);
        Assert.Equal(endpoint, sender.Attempts.Single().Endpoint);
        Assert.Single(await db.Set<ReleaseDeliveryResultEntity>().Where(x => x.ReleaseId == payload.ReleaseId).ToListAsync());
    }

    [Fact]
    public async Task Same_account_keeps_two_fresh_different_endpoints_active()
    {
        await ResetNotificationsState();
        using var login = await LoginAsAdmin();

        await RegisterSubscription("install-phone", "https://push.example.test/subscriptions/phone", login.Client);
        await ClaimSubscription("install-phone", login.Client);
        await RegisterSubscription("install-tablet", "https://push.example.test/subscriptions/tablet", login.Client);
        await ClaimSubscription("install-tablet", login.Client);

        var payload = await QueueAndDispatch("pwa-2026-04-21-1010-two-devices");

        Assert.Equal("Succeeded", payload.Status);
        Assert.Equal(2, payload.SentCount);

        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
        var sender = scope.ServiceProvider.GetRequiredService<InMemoryWebPushDeliveryClient>();

        Assert.Equal(2, await db.Set<WebPushSubscriptionEntity>().CountAsync(x => x.AccountId == login.AccountId && x.IsActive));
        Assert.Equal(2, sender.Attempts.Count);
        Assert.Contains(sender.Attempts, x => x.Endpoint == "https://push.example.test/subscriptions/phone");
        Assert.Contains(sender.Attempts, x => x.Endpoint == "https://push.example.test/subscriptions/tablet");
    }

    [Fact]
    public async Task Claim_subscription_updates_account_id_and_last_seen()
    {
        await ResetNotificationsState();
        var claimedAt = TruncateToPostgresPrecision(DateTimeOffset.UtcNow);
        var registeredAt = claimedAt.AddMinutes(-5);
        _fixture.Factory.TimeProvider.SetUtcNow(registeredAt);
        using var login = await LoginAsAdmin();

        await RegisterSubscription("install-claim", "https://push.example.test/subscriptions/claim-last-seen", login.Client);

        _fixture.Factory.TimeProvider.SetUtcNow(claimedAt);
        await ClaimSubscription("install-claim", login.Client);

        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
        var subscription = await db.Set<WebPushSubscriptionEntity>().SingleAsync(x => x.InstallationId == "install-claim");

        Assert.Equal(login.AccountId, subscription.AccountId);
        Assert.True(subscription.IsActive);
        Assert.Null(subscription.DeactivatedAtUtc);
        Assert.Equal(claimedAt, subscription.UpdatedAtUtc);
    }

    [Fact]
    public async Task Dispatch_deactivates_stale_subscription_without_delivery_result()
    {
        await ResetNotificationsState();
        var now = TruncateToPostgresPrecision(DateTimeOffset.UtcNow);
        _fixture.Factory.TimeProvider.SetUtcNow(now);

        await using (var scope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
            db.Set<WebPushSubscriptionEntity>().AddRange(
                new WebPushSubscriptionEntity
                {
                    InstallationId = "install-stale",
                    Endpoint = "https://push.example.test/subscriptions/stale",
                    P256Dh = "key-p256dh",
                    Auth = "key-auth",
                    Channels = ["app_release"],
                    IsActive = true,
                    CreatedAtUtc = now.AddDays(-60),
                    UpdatedAtUtc = now.AddDays(-31),
                },
                new WebPushSubscriptionEntity
                {
                    InstallationId = "install-fresh",
                    Endpoint = "https://push.example.test/subscriptions/fresh",
                    P256Dh = "key-p256dh",
                    Auth = "key-auth",
                    Channels = ["app_release"],
                    IsActive = true,
                    CreatedAtUtc = now.AddDays(-2),
                    UpdatedAtUtc = now.AddHours(-1),
                });
            await db.SaveChangesAsync();
        }

        var payload = await QueueAndDispatch("pwa-2026-04-21-1030-stale");

        Assert.Equal("Succeeded", payload.Status);
        Assert.Equal(1, payload.SentCount);
        Assert.Equal(0, payload.GoneCount);
        Assert.Equal(0, payload.FailedCount);

        await using var assertionScope = _fixture.Factory.Services.CreateAsyncScope();
        var assertionDb = assertionScope.ServiceProvider.GetRequiredService<RemodulDbContext>();
        var sender = assertionScope.ServiceProvider.GetRequiredService<InMemoryWebPushDeliveryClient>();

        var stale = await assertionDb.Set<WebPushSubscriptionEntity>().SingleAsync(x => x.InstallationId == "install-stale");
        Assert.False(stale.IsActive);
        Assert.Equal(now, stale.DeactivatedAtUtc);
        Assert.Single(sender.Attempts);
        Assert.DoesNotContain(sender.Attempts, x => x.Endpoint == "https://push.example.test/subscriptions/stale");
        Assert.DoesNotContain(
            await assertionDb.Set<ReleaseDeliveryResultEntity>().Where(x => x.ReleaseId == payload.ReleaseId).ToListAsync(),
            x => x.InstallationId == "install-stale");
    }

    [Fact]
    public async Task Dispatch_deactivates_endpoint_rejected_by_policy_without_sending_to_it()
    {
        await ResetNotificationsState();
        var now = TruncateToPostgresPrecision(DateTimeOffset.UtcNow);
        _fixture.Factory.TimeProvider.SetUtcNow(now);

        await using (var scope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
            db.Set<WebPushSubscriptionEntity>().AddRange(
                new WebPushSubscriptionEntity
                {
                    InstallationId = "install-invalid",
                    Endpoint = "https://169.254.169.254/subscriptions/metadata",
                    P256Dh = "key-p256dh",
                    Auth = "key-auth",
                    Channels = ["app_release"],
                    IsActive = true,
                    CreatedAtUtc = now.AddHours(-1),
                    UpdatedAtUtc = now.AddHours(-1),
                },
                new WebPushSubscriptionEntity
                {
                    InstallationId = "install-valid",
                    Endpoint = "https://push.example.test/subscriptions/valid",
                    P256Dh = "key-p256dh",
                    Auth = "key-auth",
                    Channels = ["app_release"],
                    IsActive = true,
                    CreatedAtUtc = now.AddHours(-1),
                    UpdatedAtUtc = now.AddHours(-1),
                });

            await db.SaveChangesAsync();
        }

        var payload = await QueueAndDispatch("pwa-2026-04-21-1040-invalid-endpoint");

        Assert.Equal("Succeeded", payload.Status);
        Assert.Equal(1, payload.SentCount);
        Assert.Equal(0, payload.GoneCount);
        Assert.Equal(1, payload.FailedCount);

        await using var assertionScope = _fixture.Factory.Services.CreateAsyncScope();
        var assertionDb = assertionScope.ServiceProvider.GetRequiredService<RemodulDbContext>();
        var sender = assertionScope.ServiceProvider.GetRequiredService<InMemoryWebPushDeliveryClient>();

        var invalid = await assertionDb.Set<WebPushSubscriptionEntity>().SingleAsync(x => x.InstallationId == "install-invalid");
        Assert.False(invalid.IsActive);
        Assert.Equal(now, invalid.DeactivatedAtUtc);
        Assert.DoesNotContain(sender.Attempts, x => x.Endpoint == "https://169.254.169.254/subscriptions/metadata");
        Assert.Contains(sender.Attempts, x => x.Endpoint == "https://push.example.test/subscriptions/valid");

        var delivery = await assertionDb.Set<ReleaseDeliveryResultEntity>()
            .SingleAsync(x => x.ReleaseId == payload.ReleaseId && x.InstallationId == "install-invalid");
        Assert.Equal("Failed", delivery.Status);
        Assert.Equal("ENDPOINT_NOT_ALLOWED", delivery.LastError);
    }

    [Fact]
    public async Task Delete_subscription_soft_deactivates_record()
    {
        await ResetNotificationsState();
        var now = new DateTimeOffset(2026, 4, 21, 11, 0, 0, TimeSpan.Zero);
        _fixture.Factory.TimeProvider.SetUtcNow(now);
        using var login = await LoginAsAdmin();

        await RegisterSubscription("install-delete", "https://push.example.test/subscriptions/delete", login.Client);

        var response = await login.Client.DeleteAsync("/api/notifications/web-push/subscriptions/install-delete");

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);

        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
        var subscription = await db.Set<WebPushSubscriptionEntity>().SingleAsync(x => x.InstallationId == "install-delete");

        Assert.False(subscription.IsActive);
        Assert.Equal(now, subscription.UpdatedAtUtc);
        Assert.Equal(now, subscription.DeactivatedAtUtc);
    }

    [Fact]
    public async Task Authenticated_subscription_write_endpoints_are_rate_limited()
    {
        await ResetNotificationsState();
        using var login = await LoginAsAdmin();
        var client = login.Client;
        client.DefaultRequestHeaders.Add("X-Test-RateLimit-Key", $"web-push-{Guid.NewGuid():N}");

        HttpResponseMessage? limitedResponse = null;
        for (var index = 0; index < 31; index++)
        {
            var response = await client.PutAsJsonAsync(
                $"/api/notifications/web-push/subscriptions/rate-{index:D2}",
                CreateSubscriptionRequest($"https://push.example.test/subscriptions/rate-{index:D2}"));

            if (response.StatusCode == HttpStatusCode.TooManyRequests)
            {
                limitedResponse = response;
                break;
            }
        }

        Assert.NotNull(limitedResponse);
        var payload = await limitedResponse.Content.ReadFromJsonAsync<ErrorCodeResponse>();
        Assert.NotNull(payload);
        Assert.Equal("RATE_LIMITED", payload.Code);
    }

    private static async Task RegisterSubscription(string installationId, string endpoint, HttpClient client)
    {
        var response = await client.PutAsJsonAsync(
            $"/api/notifications/web-push/subscriptions/{installationId}",
            CreateSubscriptionRequest(endpoint));

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
    }

    private static async Task ClaimSubscription(string installationId, HttpClient client)
    {
        var response = await client.PostAsync(
            $"/api/notifications/web-push/subscriptions/{installationId}/claim",
            content: null);

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
    }

    private async Task<ReleaseStatusPayload> QueueAndDispatch(string releaseId)
    {
        using var login = await LoginAsAdmin();
        var client = login.Client;

        var queueResponse = await client.PostAsJsonAsync(
            "/api/notifications/releases",
            new
            {
                releaseId,
                gitSha = "abcd1234",
                builtAtUtc = "2026-04-21T10:00:00.000Z",
                title = "Nowa wersja Remodul",
                body = "Dotknij, aby otworzyć aktualną wersję aplikacji.",
                url = "/login",
            });

        Assert.Equal(HttpStatusCode.Accepted, queueResponse.StatusCode);

        var dispatchResponse = await client.PostAsync($"/api/notifications/releases/{releaseId}/dispatch", content: null);
        Assert.Equal(HttpStatusCode.OK, dispatchResponse.StatusCode);

        var payload = await dispatchResponse.Content.ReadFromJsonAsync<ReleaseStatusPayload>();
        Assert.NotNull(payload);
        return payload;
    }

    private async Task<AuthenticatedTestSession> LoginAsAdmin()
        => await _fixture.Factory.LoginAsCookieSession("admin", "admin");

    private async Task ResetNotificationsState()
    {
        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
        var sender = scope.ServiceProvider.GetRequiredService<InMemoryWebPushDeliveryClient>();
        _fixture.Factory.TimeProvider.SetUtcNow(null);
        sender.Reset();
        await db.Set<ReleaseDeliveryResultEntity>().ExecuteDeleteAsync();
        await db.Set<ReleaseDispatchEntity>().ExecuteDeleteAsync();
        await db.Set<ReleaseAnnouncementEntity>().ExecuteDeleteAsync();
        await db.Set<WebPushSubscriptionEntity>().ExecuteDeleteAsync();
    }

    private static object CreateSubscriptionRequest(string endpoint)
        => new
        {
            endpoint,
            expirationTime = (string?)null,
            keys = new { p256dh = "key-p256dh", auth = "key-auth" },
            channels = new[] { "app_release" },
        };

    private sealed record ErrorCodeResponse(string Code);
    private sealed record ReleaseStatusPayload(
        string ReleaseId,
        string Status,
        int AttemptCount,
        int SentCount,
        int GoneCount,
        int FailedCount,
        DateTimeOffset? LastAttemptAtUtc);

    private static DateTimeOffset TruncateToPostgresPrecision(DateTimeOffset value)
    {
        var utc = value.ToUniversalTime();
        return new DateTimeOffset(utc.Ticks - utc.Ticks % 10, TimeSpan.Zero);
    }
}
