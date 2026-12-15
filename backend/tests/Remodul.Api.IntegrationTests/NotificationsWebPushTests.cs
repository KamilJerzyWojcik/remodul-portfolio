using System.Net;
using System.Net.Http.Json;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.EntityFrameworkCore;
using Remodul.Api.Infrastructure.Persistence;
using Remodul.Iam.Domain;
using Remodul.Iam.Infrastructure;
using Remodul.Notifications.Infrastructure;

namespace Remodul.Api.IntegrationTests;

public sealed class NotificationsWebPushTests(PostgresDatabaseFixture fixture) : IClassFixture<PostgresDatabaseFixture>
{
    private readonly PostgresDatabaseFixture _fixture = fixture;

    [Fact]
    public async Task Anonymous_installation_cannot_register_subscription()
    {
        await ResetNotificationsState();
        var installationId = $"install_{Guid.NewGuid():N}";

        var response = await _fixture.Client.PutAsJsonAsync(
            $"/api/notifications/web-push/subscriptions/{installationId}",
            new
            {
                endpoint = "https://push.example.test/subscriptions/ok",
                expirationTime = (string?)null,
                keys = new { p256dh = "key-p256dh", auth = "key-auth" },
                channels = new[] { "app_release" },
            });

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task Anonymous_installation_cannot_delete_subscription()
    {
        await ResetNotificationsState();

        var response = await _fixture.Client.DeleteAsync("/api/notifications/web-push/subscriptions/install-delete");

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task Authenticated_user_can_register_app_release_subscription()
    {
        await ResetNotificationsState();
        var installationId = $"install_{Guid.NewGuid():N}";
        using var login = await LoginAsAdmin();

        var response = await login.Client.PutAsJsonAsync(
            $"/api/notifications/web-push/subscriptions/{installationId}",
            new
            {
                endpoint = "https://push.example.test/subscriptions/ok",
                expirationTime = (string?)null,
                keys = new { p256dh = "key-p256dh", auth = "key-auth" },
                channels = new[] { "app_release" },
            });

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);

        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();

        var subscription = await db.Set<WebPushSubscriptionEntity>().SingleAsync(x => x.InstallationId == installationId);

        Assert.Equal(login.AccountId, subscription.AccountId);
        Assert.True(subscription.IsActive);
        Assert.Equal("https://push.example.test/subscriptions/ok", subscription.Endpoint);
        Assert.Equal(new[] { "app_release" }, subscription.Channels);
    }

    [Fact]
    public async Task Authenticated_user_can_register_order_action_channels()
    {
        await ResetNotificationsState();
        var installationId = $"install_{Guid.NewGuid():N}";
        using var login = await LoginAsAdmin();
        var channels = new[]
        {
            "app_release",
            "orders_partner_actions",
            "orders_warehouseman_actions",
            "orders_foreman_actions",
            "orders_coordinator_alerts",
        };

        var response = await login.Client.PutAsJsonAsync(
            $"/api/notifications/web-push/subscriptions/{installationId}",
            new
            {
                endpoint = "https://push.example.test/subscriptions/order-actions",
                expirationTime = (string?)null,
                keys = new { p256dh = "key-p256dh", auth = "key-auth" },
                channels,
            });

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);

        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();

        var subscription = await db.Set<WebPushSubscriptionEntity>().SingleAsync(x => x.InstallationId == installationId);

        Assert.Equal(login.AccountId, subscription.AccountId);
        Assert.True(subscription.IsActive);
        Assert.Equal("https://push.example.test/subscriptions/order-actions", subscription.Endpoint);
        Assert.Equal(channels, subscription.Channels);
    }

    [Fact]
    public async Task Authenticated_user_cannot_register_non_release_channels()
    {
        await ResetNotificationsState();
        var installationId = $"install_{Guid.NewGuid():N}";
        using var login = await LoginAsAdmin();

        var response = await login.Client.PutAsJsonAsync(
            $"/api/notifications/web-push/subscriptions/{installationId}",
            new
            {
                endpoint = "https://push.example.test/subscriptions/rejected",
                expirationTime = (string?)null,
                keys = new { p256dh = "key-p256dh", auth = "key-auth" },
                channels = new[] { "orders_status" },
            });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);

        var payload = await response.Content.ReadFromJsonAsync<ErrorCodeResponse>();
        Assert.NotNull(payload);
        Assert.Equal("NOTIFICATIONS_CHANNEL_NOT_ALLOWED", payload.Code);
    }

    [Theory]
    [InlineData("http://push.example.test/subscriptions/insecure")]
    [InlineData("https://localhost/subscriptions/local")]
    [InlineData("https://127.0.0.1/subscriptions/local")]
    [InlineData("https://169.254.169.254/subscriptions/metadata")]
    [InlineData("https://evil.example.test/subscriptions/outside-allowlist")]
    public async Task Authenticated_user_cannot_register_endpoint_outside_push_policy(string endpoint)
    {
        await ResetNotificationsState();
        var installationId = $"install_{Guid.NewGuid():N}";
        using var login = await LoginAsAdmin();

        var response = await login.Client.PutAsJsonAsync(
            $"/api/notifications/web-push/subscriptions/{installationId}",
            new
            {
                endpoint,
                expirationTime = (string?)null,
                keys = new { p256dh = "key-p256dh", auth = "key-auth" },
                channels = new[] { "app_release" },
            });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<ErrorCodeResponse>();
        Assert.NotNull(payload);
        Assert.Equal("NOTIFICATIONS_PUSH_ENDPOINT_NOT_ALLOWED", payload.Code);
    }

    [Fact]
    public async Task Authenticated_user_can_idempotently_claim_own_installation_subscription()
    {
        await ResetNotificationsState();
        var installationId = $"install_{Guid.NewGuid():N}";
        using var login = await LoginAsAdmin();

        var registerResponse = await login.Client.PutAsJsonAsync(
            $"/api/notifications/web-push/subscriptions/{installationId}",
            new
            {
                endpoint = "https://push.example.test/subscriptions/claim",
                expirationTime = (string?)null,
                keys = new { p256dh = "key-p256dh", auth = "key-auth" },
                channels = new[] { "app_release" },
            });
        Assert.Equal(HttpStatusCode.NoContent, registerResponse.StatusCode);

        var client = login.Client;

        var claimResponse = await client.PostAsync($"/api/notifications/web-push/subscriptions/{installationId}/claim", content: null);

        Assert.Equal(HttpStatusCode.NoContent, claimResponse.StatusCode);

        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();

        var subscription = await db.Set<WebPushSubscriptionEntity>().SingleAsync(x => x.InstallationId == installationId);
        Assert.Equal(login.AccountId, subscription.AccountId);
    }

    [Fact]
    public async Task Authenticated_user_cannot_claim_subscription_owned_by_another_account()
    {
        await ResetNotificationsState();
        var installationId = $"install_{Guid.NewGuid():N}";
        using var login = await LoginAsAdmin();

        await using (var scope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
            var foreignAccountId = Guid.NewGuid();
            db.Set<AccountEntity>().Add(
                new AccountEntity
                {
                    Id = foreignAccountId,
                    CompanyName = "Foreign owner",
                    Login = $"foreign-{Guid.NewGuid():N}",
                    PasswordHash = "not-used",
                    Role = AccountRole.Client,
                    AccountKind = AccountKind.TenantOwner,
                    Status = AccountStatus.Active,
                });

            db.Set<WebPushSubscriptionEntity>().Add(
                new WebPushSubscriptionEntity
                {
                    InstallationId = installationId,
                    Endpoint = "https://push.example.test/subscriptions/foreign",
                    P256Dh = "key-p256dh",
                    Auth = "key-auth",
                    Channels = ["app_release"],
                    AccountId = foreignAccountId,
                    IsActive = true,
                    CreatedAtUtc = DateTimeOffset.UtcNow,
                    UpdatedAtUtc = DateTimeOffset.UtcNow,
                });

            await db.SaveChangesAsync();
        }

        var response = await login.Client.PostAsync($"/api/notifications/web-push/subscriptions/{installationId}/claim", content: null);

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task Publishing_release_queues_dispatch_without_sending_push_immediately_and_is_idempotent()
    {
        await ResetNotificationsState();
        await using (var scope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var seedDb = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
            seedDb.Set<WebPushSubscriptionEntity>().Add(
                new WebPushSubscriptionEntity
                {
                    InstallationId = $"install_ok_{Guid.NewGuid():N}",
                    Endpoint = "https://push.example.test/subscriptions/ok",
                    P256Dh = "key-p256dh",
                    Auth = "key-auth",
                    Channels = ["app_release"],
                    IsActive = true,
                    CreatedAtUtc = DateTimeOffset.UtcNow,
                    UpdatedAtUtc = DateTimeOffset.UtcNow,
                });

            await seedDb.SaveChangesAsync();
        }

        using var login = await LoginAsAdmin();
        var client = login.Client;

        var publishResponse = await client.PostAsJsonAsync(
            "/api/notifications/releases",
            new
            {
                releaseId = "pwa-2026-04-09-0800-abcd1234",
                gitSha = "abcd1234",
                builtAtUtc = "2026-04-09T08:00:00.000Z",
                title = "Nowa wersja Remodul",
                body = "Dotknij, aby otworzyć aktualną wersję aplikacji.",
                url = "/login",
            });

        Assert.Equal(HttpStatusCode.Accepted, publishResponse.StatusCode);
        var publishPayload = await publishResponse.Content.ReadFromJsonAsync<ReleaseStatusPayload>();
        Assert.NotNull(publishPayload);
        Assert.Equal("Queued", publishPayload.Status);
        Assert.Equal(0, publishPayload.AttemptCount);

        var publishAgainResponse = await client.PostAsJsonAsync(
            "/api/notifications/releases",
            new
            {
                releaseId = "pwa-2026-04-09-0800-abcd1234",
                gitSha = "abcd1234",
                builtAtUtc = "2026-04-09T08:00:00.000Z",
                title = "Nowa wersja Remodul",
                body = "Dotknij, aby otworzyć aktualną wersję aplikacji.",
                url = "/login",
            });

        Assert.Equal(HttpStatusCode.OK, publishAgainResponse.StatusCode);
        var secondPayload = await publishAgainResponse.Content.ReadFromJsonAsync<ReleaseStatusPayload>();
        Assert.NotNull(secondPayload);
        Assert.Equal("Queued", secondPayload.Status);
        Assert.Equal(0, secondPayload.AttemptCount);

        await using var assertionScope = _fixture.Factory.Services.CreateAsyncScope();
        var db = assertionScope.ServiceProvider.GetRequiredService<RemodulDbContext>();
        var sender = assertionScope.ServiceProvider.GetRequiredService<InMemoryWebPushDeliveryClient>();

        Assert.Empty(sender.Attempts);
        Assert.Single(await db.Set<ReleaseAnnouncementEntity>().ToListAsync());
        Assert.Single(await db.Set<ReleaseDispatchEntity>().ToListAsync());
        Assert.Empty(await db.Set<ReleaseDeliveryResultEntity>().ToListAsync());
    }

    [Fact]
    public async Task Dispatch_sends_release_pushes_records_delivery_results_and_prunes_gone_endpoints()
    {
        await ResetNotificationsState();
        await using (var scope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var seedDb = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
            seedDb.Set<WebPushSubscriptionEntity>().AddRange(
                new WebPushSubscriptionEntity
                {
                    InstallationId = $"install_ok_{Guid.NewGuid():N}",
                    Endpoint = "https://push.example.test/subscriptions/ok",
                    P256Dh = "key-p256dh",
                    Auth = "key-auth",
                    Channels = ["app_release"],
                    IsActive = true,
                    CreatedAtUtc = DateTimeOffset.UtcNow,
                    UpdatedAtUtc = DateTimeOffset.UtcNow,
                },
                new WebPushSubscriptionEntity
                {
                    InstallationId = $"install_gone_{Guid.NewGuid():N}",
                    Endpoint = "https://push.example.test/subscriptions/gone",
                    P256Dh = "key-p256dh",
                    Auth = "key-auth",
                    Channels = ["app_release"],
                    IsActive = true,
                    CreatedAtUtc = DateTimeOffset.UtcNow,
                    UpdatedAtUtc = DateTimeOffset.UtcNow,
                },
                new WebPushSubscriptionEntity
                {
                    InstallationId = $"install_other_{Guid.NewGuid():N}",
                    Endpoint = "https://push.example.test/subscriptions/other",
                    P256Dh = "key-p256dh",
                    Auth = "key-auth",
                    Channels = ["orders_status"],
                    IsActive = true,
                    CreatedAtUtc = DateTimeOffset.UtcNow,
                    UpdatedAtUtc = DateTimeOffset.UtcNow,
                });

            await seedDb.SaveChangesAsync();
        }

        using var login = await LoginAsAdmin();
        var client = login.Client;

        var queueResponse = await client.PostAsJsonAsync(
            "/api/notifications/releases",
            new
            {
                releaseId = "pwa-2026-04-09-0800-abcd1234",
                gitSha = "abcd1234",
                builtAtUtc = "2026-04-09T08:00:00.000Z",
                title = "Nowa wersja Remodul",
                body = "Dotknij, aby otworzyć aktualną wersję aplikacji.",
                url = "/login",
            });

        Assert.Equal(HttpStatusCode.Accepted, queueResponse.StatusCode);

        var dispatchResponse = await client.PostAsync("/api/notifications/releases/pwa-2026-04-09-0800-abcd1234/dispatch", content: null);

        Assert.Equal(HttpStatusCode.OK, dispatchResponse.StatusCode);
        var dispatchPayload = await dispatchResponse.Content.ReadFromJsonAsync<ReleaseStatusPayload>();
        Assert.NotNull(dispatchPayload);
        Assert.Equal("Succeeded", dispatchPayload.Status);
        Assert.Equal(1, dispatchPayload.AttemptCount);
        Assert.Equal(1, dispatchPayload.SentCount);
        Assert.Equal(1, dispatchPayload.GoneCount);
        Assert.Equal(0, dispatchPayload.FailedCount);

        await using var assertionScope = _fixture.Factory.Services.CreateAsyncScope();
        var db = assertionScope.ServiceProvider.GetRequiredService<RemodulDbContext>();
        var sender = assertionScope.ServiceProvider.GetRequiredService<InMemoryWebPushDeliveryClient>();

        var release = await db.Set<ReleaseAnnouncementEntity>().SingleAsync(x => x.ReleaseId == "pwa-2026-04-09-0800-abcd1234");
        Assert.Equal("abcd1234", release.GitSha);
        Assert.Equal(2, sender.Attempts.Count);
        Assert.Contains(sender.Attempts, x => x.Endpoint == "https://push.example.test/subscriptions/ok");
        Assert.Contains(sender.Attempts, x => x.Endpoint == "https://push.example.test/subscriptions/gone");
        Assert.DoesNotContain(sender.Attempts, x => x.Endpoint == "https://push.example.test/subscriptions/other");

        var dispatch = await db.Set<ReleaseDispatchEntity>().SingleAsync(x => x.ReleaseId == "pwa-2026-04-09-0800-abcd1234");
        Assert.Equal("Succeeded", dispatch.Status);

        var deliveryResults = await db.Set<ReleaseDeliveryResultEntity>()
            .Where(x => x.ReleaseId == "pwa-2026-04-09-0800-abcd1234")
            .OrderBy(x => x.InstallationId)
            .ToListAsync();

        Assert.Equal(2, deliveryResults.Count);
        Assert.Contains(deliveryResults, x => x.Status == "SentToPushService");
        Assert.Contains(deliveryResults, x => x.Status == "Gone");

        var goneSubscription = await db.Set<WebPushSubscriptionEntity>().SingleAsync(x => x.Endpoint == "https://push.example.test/subscriptions/gone");
        Assert.False(goneSubscription.IsActive);
        Assert.NotNull(goneSubscription.DeactivatedAtUtc);
    }

    [Fact]
    public async Task Dispatch_marks_retry_scheduled_when_delivery_fails_and_continues_other_deliveries()
    {
        await ResetNotificationsState();
        await using (var scope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var seedDb = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
            seedDb.Set<WebPushSubscriptionEntity>().AddRange(
                new WebPushSubscriptionEntity
                {
                    InstallationId = "install-00-error",
                    Endpoint = "https://push.example.test/subscriptions/error",
                    P256Dh = "key-p256dh",
                    Auth = "key-auth",
                    Channels = ["app_release"],
                    IsActive = true,
                    CreatedAtUtc = DateTimeOffset.UtcNow,
                    UpdatedAtUtc = DateTimeOffset.UtcNow,
                },
                new WebPushSubscriptionEntity
                {
                    InstallationId = "install-01-ok",
                    Endpoint = "https://push.example.test/subscriptions/ok",
                    P256Dh = "key-p256dh",
                    Auth = "key-auth",
                    Channels = ["app_release"],
                    IsActive = true,
                    CreatedAtUtc = DateTimeOffset.UtcNow,
                    UpdatedAtUtc = DateTimeOffset.UtcNow,
                });

            await seedDb.SaveChangesAsync();
        }

        await using (var setupScope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var setupSender = setupScope.ServiceProvider.GetRequiredService<InMemoryWebPushDeliveryClient>();
            setupSender.ThrowForEndpoint("https://push.example.test/subscriptions/error");
        }

        using var login = await LoginAsAdmin();
        var client = login.Client;

        var queueResponse = await client.PostAsJsonAsync(
            "/api/notifications/releases",
            new
            {
                releaseId = "pwa-2026-04-09-0900-abcd1234",
                gitSha = "abcd1234",
                builtAtUtc = "2026-04-09T09:00:00.000Z",
                title = "Nowa wersja Remodul",
                body = "Dotknij, aby otworzyć aktualną wersję aplikacji.",
                url = "/login",
            });

        Assert.Equal(HttpStatusCode.Accepted, queueResponse.StatusCode);

        var dispatchResponse = await client.PostAsync("/api/notifications/releases/pwa-2026-04-09-0900-abcd1234/dispatch", content: null);
        Assert.Equal(HttpStatusCode.OK, dispatchResponse.StatusCode);

        var dispatchPayload = await dispatchResponse.Content.ReadFromJsonAsync<ReleaseStatusPayload>();
        Assert.NotNull(dispatchPayload);
        Assert.Equal("RetryScheduled", dispatchPayload.Status);
        Assert.Equal(1, dispatchPayload.AttemptCount);
        Assert.Equal(1, dispatchPayload.SentCount);
        Assert.Equal(0, dispatchPayload.GoneCount);
        Assert.Equal(1, dispatchPayload.FailedCount);

        var statusPayload = await client.GetFromJsonAsync<ReleaseStatusPayload>("/api/notifications/releases/pwa-2026-04-09-0900-abcd1234");
        Assert.NotNull(statusPayload);
        Assert.Equal("RetryScheduled", statusPayload.Status);
        Assert.Equal(1, statusPayload.AttemptCount);
        Assert.Equal(1, statusPayload.FailedCount);
        Assert.Equal(1, statusPayload.SentCount);

        await using var assertionScope = _fixture.Factory.Services.CreateAsyncScope();
        var sender = assertionScope.ServiceProvider.GetRequiredService<InMemoryWebPushDeliveryClient>();
        var db = assertionScope.ServiceProvider.GetRequiredService<RemodulDbContext>();

        Assert.Equal(2, sender.Attempts.Count);
        Assert.Contains(sender.Attempts, x => x.Endpoint == "https://push.example.test/subscriptions/error");
        Assert.Contains(sender.Attempts, x => x.Endpoint == "https://push.example.test/subscriptions/ok");

        var deliveryResults = await db.Set<ReleaseDeliveryResultEntity>()
            .Where(x => x.ReleaseId == "pwa-2026-04-09-0900-abcd1234")
            .OrderBy(x => x.InstallationId)
            .ToListAsync();

        Assert.Equal(2, deliveryResults.Count);
        Assert.Contains(deliveryResults, x => x.Status == "Failed");
        Assert.Contains(deliveryResults, x => x.Status == "SentToPushService");
    }

    [Fact]
    public async Task Dispatch_retry_skips_installations_already_sent_in_previous_attempt()
    {
        await ResetNotificationsState();
        await using (var scope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var seedDb = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
            seedDb.Set<WebPushSubscriptionEntity>().AddRange(
                new WebPushSubscriptionEntity
                {
                    InstallationId = "install-00-ok",
                    Endpoint = "https://push.example.test/subscriptions/ok",
                    P256Dh = "key-p256dh",
                    Auth = "key-auth",
                    Channels = ["app_release"],
                    IsActive = true,
                    CreatedAtUtc = DateTimeOffset.UtcNow,
                    UpdatedAtUtc = DateTimeOffset.UtcNow,
                },
                new WebPushSubscriptionEntity
                {
                    InstallationId = "install-01-error",
                    Endpoint = "https://push.example.test/subscriptions/error",
                    P256Dh = "key-p256dh",
                    Auth = "key-auth",
                    Channels = ["app_release"],
                    IsActive = true,
                    CreatedAtUtc = DateTimeOffset.UtcNow,
                    UpdatedAtUtc = DateTimeOffset.UtcNow,
                });

            await seedDb.SaveChangesAsync();
        }

        await using (var setupScope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var sender = setupScope.ServiceProvider.GetRequiredService<InMemoryWebPushDeliveryClient>();
            sender.ThrowForEndpoint("https://push.example.test/subscriptions/error");
        }

        using var login = await LoginAsAdmin();
        var client = login.Client;

        var fixedNow = new DateTimeOffset(2026, 4, 9, 9, 15, 0, TimeSpan.Zero);
        _fixture.Factory.TimeProvider.SetUtcNow(fixedNow);

        var queueResponse = await client.PostAsJsonAsync(
            "/api/notifications/releases",
            new
            {
                releaseId = "pwa-2026-04-09-0915-abcd1234",
                gitSha = "abcd1234",
                builtAtUtc = "2026-04-09T09:15:00.000Z",
                title = "Nowa wersja Remodul",
                body = "Dotknij, aby otworzyć aktualną wersję aplikacji.",
                url = "/login",
            });

        Assert.Equal(HttpStatusCode.Accepted, queueResponse.StatusCode);

        var firstDispatchResponse = await client.PostAsync("/api/notifications/releases/pwa-2026-04-09-0915-abcd1234/dispatch", content: null);
        Assert.Equal(HttpStatusCode.OK, firstDispatchResponse.StatusCode);

        var firstPayload = await firstDispatchResponse.Content.ReadFromJsonAsync<ReleaseStatusPayload>();
        Assert.NotNull(firstPayload);
        Assert.Equal("RetryScheduled", firstPayload.Status);
        Assert.Equal(1, firstPayload.SentCount);
        Assert.Equal(1, firstPayload.FailedCount);
        Assert.Equal(fixedNow, firstPayload.LastAttemptAtUtc);

        await using (var secondSetupScope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var sender = secondSetupScope.ServiceProvider.GetRequiredService<InMemoryWebPushDeliveryClient>();
            sender.AllowEndpoint("https://push.example.test/subscriptions/error");
        }

        var secondDispatchResponse = await client.PostAsync("/api/notifications/releases/pwa-2026-04-09-0915-abcd1234/dispatch", content: null);
        Assert.Equal(HttpStatusCode.OK, secondDispatchResponse.StatusCode);

        var secondPayload = await secondDispatchResponse.Content.ReadFromJsonAsync<ReleaseStatusPayload>();
        Assert.NotNull(secondPayload);
        Assert.Equal("Succeeded", secondPayload.Status);
        Assert.Equal(2, secondPayload.AttemptCount);
        Assert.Equal(2, secondPayload.SentCount);
        Assert.Equal(0, secondPayload.FailedCount);
        Assert.Equal(fixedNow, secondPayload.LastAttemptAtUtc);

        await using var assertionScope = _fixture.Factory.Services.CreateAsyncScope();
        var senderAfter = assertionScope.ServiceProvider.GetRequiredService<InMemoryWebPushDeliveryClient>();
        var db = assertionScope.ServiceProvider.GetRequiredService<RemodulDbContext>();

        Assert.Equal(3, senderAfter.Attempts.Count);
        Assert.Equal(1, senderAfter.Attempts.Count(x => x.Endpoint == "https://push.example.test/subscriptions/ok"));
        Assert.Equal(2, senderAfter.Attempts.Count(x => x.Endpoint == "https://push.example.test/subscriptions/error"));

        var deliveryResults = await db.Set<ReleaseDeliveryResultEntity>()
            .Where(x => x.ReleaseId == "pwa-2026-04-09-0915-abcd1234")
            .OrderBy(x => x.InstallationId)
            .ToListAsync();

        Assert.Equal(2, deliveryResults.Count);
        Assert.All(deliveryResults, x => Assert.Equal("SentToPushService", x.Status));
        Assert.Equal(1, Assert.Single(deliveryResults, x => x.InstallationId == "install-00-ok").LastDispatchAttemptNumber);
        Assert.Equal(2, Assert.Single(deliveryResults, x => x.InstallationId == "install-01-error").LastDispatchAttemptNumber);
    }

    [Fact]
    public async Task Dispatch_retry_retries_resubscribed_installation_after_gone()
    {
        await ResetNotificationsState();
        await using (var scope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var seedDb = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
            seedDb.Set<WebPushSubscriptionEntity>().AddRange(
                new WebPushSubscriptionEntity
                {
                    InstallationId = "install-00-gone",
                    Endpoint = "https://push.example.test/subscriptions/gone",
                    P256Dh = "key-p256dh",
                    Auth = "key-auth",
                    Channels = ["app_release"],
                    IsActive = true,
                    CreatedAtUtc = DateTimeOffset.UtcNow,
                    UpdatedAtUtc = DateTimeOffset.UtcNow,
                },
                new WebPushSubscriptionEntity
                {
                    InstallationId = "install-01-error",
                    Endpoint = "https://push.example.test/subscriptions/error",
                    P256Dh = "key-p256dh",
                    Auth = "key-auth",
                    Channels = ["app_release"],
                    IsActive = true,
                    CreatedAtUtc = DateTimeOffset.UtcNow,
                    UpdatedAtUtc = DateTimeOffset.UtcNow,
                },
                new WebPushSubscriptionEntity
                {
                    InstallationId = "install-02-ok",
                    Endpoint = "https://push.example.test/subscriptions/ok",
                    P256Dh = "key-p256dh",
                    Auth = "key-auth",
                    Channels = ["app_release"],
                    IsActive = true,
                    CreatedAtUtc = DateTimeOffset.UtcNow,
                    UpdatedAtUtc = DateTimeOffset.UtcNow,
                });

            await seedDb.SaveChangesAsync();
        }

        await using (var setupScope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var sender = setupScope.ServiceProvider.GetRequiredService<InMemoryWebPushDeliveryClient>();
            sender.ThrowForEndpoint("https://push.example.test/subscriptions/error");
        }

        using var login = await LoginAsAdmin();
        var client = login.Client;

        var queueResponse = await client.PostAsJsonAsync(
            "/api/notifications/releases",
            new
            {
                releaseId = "pwa-2026-04-09-0920-abcd1234",
                gitSha = "abcd1234",
                builtAtUtc = "2026-04-09T09:20:00.000Z",
                title = "Nowa wersja Remodul",
                body = "Dotknij, aby otworzyć aktualną wersję aplikacji.",
                url = "/login",
            });

        Assert.Equal(HttpStatusCode.Accepted, queueResponse.StatusCode);

        var firstDispatchResponse = await client.PostAsync("/api/notifications/releases/pwa-2026-04-09-0920-abcd1234/dispatch", content: null);
        Assert.Equal(HttpStatusCode.OK, firstDispatchResponse.StatusCode);

        var firstPayload = await firstDispatchResponse.Content.ReadFromJsonAsync<ReleaseStatusPayload>();
        Assert.NotNull(firstPayload);
        Assert.Equal("RetryScheduled", firstPayload.Status);
        Assert.Equal(1, firstPayload.AttemptCount);
        Assert.Equal(1, firstPayload.SentCount);
        Assert.Equal(1, firstPayload.GoneCount);
        Assert.Equal(1, firstPayload.FailedCount);

        var resubscribeResponse = await client.PutAsJsonAsync(
            "/api/notifications/web-push/subscriptions/install-00-gone",
            new
            {
                endpoint = "https://push.example.test/subscriptions/resubscribed",
                expirationTime = (string?)null,
                keys = new { p256dh = "key-p256dh", auth = "key-auth" },
                channels = new[] { "app_release" },
            });
        Assert.Equal(HttpStatusCode.NoContent, resubscribeResponse.StatusCode);

        await using (var secondSetupScope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var sender = secondSetupScope.ServiceProvider.GetRequiredService<InMemoryWebPushDeliveryClient>();
            sender.AllowEndpoint("https://push.example.test/subscriptions/error");
        }

        var secondDispatchResponse = await client.PostAsync("/api/notifications/releases/pwa-2026-04-09-0920-abcd1234/dispatch", content: null);
        Assert.Equal(HttpStatusCode.OK, secondDispatchResponse.StatusCode);

        var secondPayload = await secondDispatchResponse.Content.ReadFromJsonAsync<ReleaseStatusPayload>();
        Assert.NotNull(secondPayload);
        Assert.Equal("Succeeded", secondPayload.Status);
        Assert.Equal(2, secondPayload.AttemptCount);
        Assert.Equal(3, secondPayload.SentCount);
        Assert.Equal(0, secondPayload.GoneCount);
        Assert.Equal(0, secondPayload.FailedCount);

        await using var assertionScope = _fixture.Factory.Services.CreateAsyncScope();
        var senderAfter = assertionScope.ServiceProvider.GetRequiredService<InMemoryWebPushDeliveryClient>();
        var db = assertionScope.ServiceProvider.GetRequiredService<RemodulDbContext>();

        Assert.Equal(5, senderAfter.Attempts.Count);
        Assert.Equal(1, senderAfter.Attempts.Count(x => x.Endpoint == "https://push.example.test/subscriptions/ok"));
        Assert.Equal(1, senderAfter.Attempts.Count(x => x.Endpoint == "https://push.example.test/subscriptions/gone"));
        Assert.Equal(1, senderAfter.Attempts.Count(x => x.Endpoint == "https://push.example.test/subscriptions/resubscribed"));
        Assert.Equal(2, senderAfter.Attempts.Count(x => x.Endpoint == "https://push.example.test/subscriptions/error"));

        var deliveryResults = await db.Set<ReleaseDeliveryResultEntity>()
            .Where(x => x.ReleaseId == "pwa-2026-04-09-0920-abcd1234")
            .OrderBy(x => x.InstallationId)
            .ToListAsync();

        Assert.Equal(3, deliveryResults.Count);
        Assert.All(deliveryResults, x => Assert.Equal("SentToPushService", x.Status));
        Assert.Equal(2, Assert.Single(deliveryResults, x => x.InstallationId == "install-00-gone").LastDispatchAttemptNumber);
        Assert.Equal(2, Assert.Single(deliveryResults, x => x.InstallationId == "install-01-error").LastDispatchAttemptNumber);
        Assert.Equal(1, Assert.Single(deliveryResults, x => x.InstallationId == "install-02-ok").LastDispatchAttemptNumber);

        var resubscribedInstallation = await db.Set<WebPushSubscriptionEntity>().SingleAsync(x => x.InstallationId == "install-00-gone");
        Assert.True(resubscribedInstallation.IsActive);
        Assert.Equal("https://push.example.test/subscriptions/resubscribed", resubscribedInstallation.Endpoint);
        Assert.Null(resubscribedInstallation.DeactivatedAtUtc);
    }

    [Fact]
    public async Task Dispatch_processes_more_than_one_batch_with_single_request()
    {
        await ResetNotificationsState();
        await using (var scope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var seedDb = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();

            for (var index = 0; index < 25; index++)
            {
                seedDb.Set<WebPushSubscriptionEntity>().Add(
                    new WebPushSubscriptionEntity
                    {
                        InstallationId = $"install-{index:D2}",
                        Endpoint = $"https://push.example.test/subscriptions/{index:D2}",
                        P256Dh = "key-p256dh",
                        Auth = "key-auth",
                        Channels = ["app_release"],
                        IsActive = true,
                        CreatedAtUtc = DateTimeOffset.UtcNow,
                        UpdatedAtUtc = DateTimeOffset.UtcNow,
                    });
            }

            await seedDb.SaveChangesAsync();
        }

        using var login = await LoginAsAdmin();
        var client = login.Client;

        var queueResponse = await client.PostAsJsonAsync(
            "/api/notifications/releases",
            new
            {
                releaseId = "pwa-2026-04-09-0930-abcd1234",
                gitSha = "abcd1234",
                builtAtUtc = "2026-04-09T09:30:00.000Z",
                title = "Nowa wersja Remodul",
                body = "Dotknij, aby otworzyć aktualną wersję aplikacji.",
                url = "/login",
            });

        Assert.Equal(HttpStatusCode.Accepted, queueResponse.StatusCode);

        var dispatchResponse = await client.PostAsync("/api/notifications/releases/pwa-2026-04-09-0930-abcd1234/dispatch", content: null);
        Assert.Equal(HttpStatusCode.OK, dispatchResponse.StatusCode);

        var dispatchPayload = await dispatchResponse.Content.ReadFromJsonAsync<ReleaseStatusPayload>();
        Assert.NotNull(dispatchPayload);
        Assert.Equal("Succeeded", dispatchPayload.Status);
        Assert.Equal(1, dispatchPayload.AttemptCount);
        Assert.Equal(25, dispatchPayload.SentCount);
        Assert.Equal(0, dispatchPayload.GoneCount);
        Assert.Equal(0, dispatchPayload.FailedCount);

        await using var assertionScope = _fixture.Factory.Services.CreateAsyncScope();
        var sender = assertionScope.ServiceProvider.GetRequiredService<InMemoryWebPushDeliveryClient>();
        var db = assertionScope.ServiceProvider.GetRequiredService<RemodulDbContext>();

        Assert.Equal(25, sender.Attempts.Count);
        Assert.Equal(25, await db.Set<ReleaseDeliveryResultEntity>().CountAsync(x => x.ReleaseId == "pwa-2026-04-09-0930-abcd1234"));
    }

    [Fact]
    public async Task Concurrent_dispatch_for_the_same_release_is_rejected_without_duplicate_delivery()
    {
        await ResetNotificationsState();
        await using (var scope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var seedDb = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
            seedDb.Set<WebPushSubscriptionEntity>().Add(
                new WebPushSubscriptionEntity
                {
                    InstallationId = $"install_ok_{Guid.NewGuid():N}",
                    Endpoint = "https://push.example.test/subscriptions/ok",
                    P256Dh = "key-p256dh",
                    Auth = "key-auth",
                    Channels = ["app_release"],
                    IsActive = true,
                    CreatedAtUtc = DateTimeOffset.UtcNow,
                    UpdatedAtUtc = DateTimeOffset.UtcNow,
                });

            await seedDb.SaveChangesAsync();
        }

        await using (var setupScope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var sender = setupScope.ServiceProvider.GetRequiredService<InMemoryWebPushDeliveryClient>();
            sender.BlockNextAttempt();
        }

        using var firstLogin = await LoginAsAdmin();
        using var secondLogin = await LoginAsAdmin();
        var firstClient = firstLogin.Client;
        var secondClient = secondLogin.Client;

        var queueResponse = await firstClient.PostAsJsonAsync(
            "/api/notifications/releases",
            new
            {
                releaseId = "pwa-2026-04-09-1000-abcd1234",
                gitSha = "abcd1234",
                builtAtUtc = "2026-04-09T10:00:00.000Z",
                title = "Nowa wersja Remodul",
                body = "Dotknij, aby otworzyć aktualną wersję aplikacji.",
                url = "/login",
            });

        Assert.Equal(HttpStatusCode.Accepted, queueResponse.StatusCode);

        Task<HttpResponseMessage> firstDispatchTask = firstClient.PostAsync("/api/notifications/releases/pwa-2026-04-09-1000-abcd1234/dispatch", content: null);

        await using (var blockedScope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var sender = blockedScope.ServiceProvider.GetRequiredService<InMemoryWebPushDeliveryClient>();
            await sender.WaitForBlockedAttemptAsync();
        }

        var secondDispatchResponse = await secondClient.PostAsync("/api/notifications/releases/pwa-2026-04-09-1000-abcd1234/dispatch", content: null);
        Assert.Equal(HttpStatusCode.Conflict, secondDispatchResponse.StatusCode);

        await using (var releaseScope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var sender = releaseScope.ServiceProvider.GetRequiredService<InMemoryWebPushDeliveryClient>();
            sender.ReleaseBlockedAttempts();
        }

        var firstDispatchResponse = await firstDispatchTask;
        Assert.Equal(HttpStatusCode.OK, firstDispatchResponse.StatusCode);

        await using var assertionScope = _fixture.Factory.Services.CreateAsyncScope();
        var senderAfter = assertionScope.ServiceProvider.GetRequiredService<InMemoryWebPushDeliveryClient>();
        Assert.Single(senderAfter.Attempts);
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

    private sealed record ErrorCodeResponse(string Code);
    private sealed record ReleaseStatusPayload(
        string ReleaseId,
        string Status,
        int AttemptCount,
        int SentCount,
        int GoneCount,
        int FailedCount,
        DateTimeOffset? LastAttemptAtUtc);
}
