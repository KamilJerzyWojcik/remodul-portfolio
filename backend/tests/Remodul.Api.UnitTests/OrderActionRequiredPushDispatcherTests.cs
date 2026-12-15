using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Remodul.Notifications.Application.Orders;
using Remodul.Notifications.Application.Ports;
using Remodul.Notifications.Application.Releases;
using Remodul.Notifications.Application.WebPush;
using Remodul.Notifications.Domain;

namespace Remodul.Api.UnitTests;

public sealed class OrderActionRequiredPushDispatcherTests
{
    [Fact]
    public async Task Dispatch_filters_subscriptions_by_account_and_channel_and_keeps_payload_safe()
    {
        var accountId = Guid.NewGuid();
        var otherAccountId = Guid.NewGuid();
        var orderId = Guid.NewGuid();
        var subscriptions = new FakeWebPushSubscriptionRepository(
            CreateSubscription("install-foreman", "https://push.example.test/foreman", accountId, NotificationChannel.OrderForemanActions),
            CreateSubscription("install-other-account", "https://push.example.test/other-account", otherAccountId, NotificationChannel.OrderForemanActions),
            CreateSubscription("install-other-channel", "https://push.example.test/other-channel", accountId, NotificationChannel.AppRelease));
        var deliveryClient = new FakeWebPushDeliveryClient();
        var dispatcher = CreateDispatcher(subscriptions, deliveryClient);

        var result = await dispatcher.Dispatch(
            new OrderActionRequiredPushDispatchRequest(
                OrderActionRequiredPushChannelNames.ForemanActions,
                orderId,
                "ForemanBeforeApproved",
                "Mozesz przejsc do etapu prac",
                "Otworz Remodul, aby zobaczyc szczegoly.",
                $"/tasks/{orderId}/workflow/during",
                [accountId],
                "history-123",
                new Dictionary<string, string?>
                {
                    ["flow"] = "before",
                    ["customerName"] = "Sensitive Customer",
                    ["rejectionNote"] = "Sensitive rejection note",
                }),
            CancellationToken.None);

        Assert.Equal(new OrderActionRequiredPushDispatchResult(1, 0, 0), result);
        Assert.Equal(NotificationChannel.OrderForemanActions, subscriptions.LastAccountDispatchChannel);
        Assert.Equal([accountId], subscriptions.LastAccountDispatchAccountIds);
        var attempt = Assert.Single(deliveryClient.Attempts);
        Assert.Equal("https://push.example.test/foreman", attempt.Endpoint);
        Assert.Equal($"order-{orderId:D}-orders_foreman_actions-ForemanBeforeApproved-history-123", attempt.NotificationId);
        Assert.Equal($"order-{orderId:D}-orders_foreman_actions-ForemanBeforeApproved", attempt.Tag);
        Assert.Equal($"/tasks/{orderId}/workflow/during", attempt.Url);
        Assert.Equal("order_action_required", attempt.Data["kind"]);
        Assert.Equal("orders_foreman_actions", attempt.Data["channel"]);
        Assert.Equal("ForemanBeforeApproved", attempt.Data["eventKind"]);
        Assert.Equal(orderId.ToString("D"), attempt.Data["orderId"]);
        Assert.Equal("history-123", attempt.Data["version"]);
        Assert.Equal("before", attempt.Data["flow"]);
        Assert.DoesNotContain("customerName", attempt.Data.Keys);
        Assert.DoesNotContain("rejectionNote", attempt.Data.Keys);
    }

    [Fact]
    public async Task Dispatch_deactivates_gone_subscriptions_and_continues_after_failures()
    {
        var accountId = Guid.NewGuid();
        var subscriptions = new FakeWebPushSubscriptionRepository(
            CreateSubscription("install-ok", "https://push.example.test/ok", accountId, NotificationChannel.OrderWarehousemanActions),
            CreateSubscription("install-gone", "https://push.example.test/gone", accountId, NotificationChannel.OrderWarehousemanActions),
            CreateSubscription("install-error", "https://push.example.test/error", accountId, NotificationChannel.OrderWarehousemanActions));
        var deliveryClient = new FakeWebPushDeliveryClient();
        deliveryClient.SetResult("https://push.example.test/gone", WebPushDeliveryResult.Failure(410));
        deliveryClient.SetException("https://push.example.test/error", new InvalidOperationException("boom"));
        var dispatcher = CreateDispatcher(subscriptions, deliveryClient);

        var result = await dispatcher.Dispatch(
            new OrderActionRequiredPushDispatchRequest(
                OrderActionRequiredPushChannelNames.WarehousemanActions,
                Guid.NewGuid(),
                "WarehousemanTaskAssigned",
                "Masz nowe zadanie magazynowe",
                "Otworz Remodul, aby zobaczyc szczegoly.",
                "/tasks/order-1",
                [accountId],
                "history-456"),
            CancellationToken.None);

        Assert.Equal(1, result.SentCount);
        Assert.Equal(1, result.GoneCount);
        Assert.Equal(1, result.FailedCount);
        Assert.Equal(3, deliveryClient.Attempts.Count);
        Assert.Contains("install-gone", subscriptions.DeactivatedInstallationIds);
    }

    [Fact]
    public async Task Dispatch_deactivates_endpoint_rejected_by_policy_without_sending_to_it()
    {
        var accountId = Guid.NewGuid();
        var rejectedEndpoint = "https://169.254.169.254/order-action";
        var subscriptions = new FakeWebPushSubscriptionRepository(
            CreateSubscription("install-rejected", rejectedEndpoint, accountId, NotificationChannel.OrderWarehousemanActions),
            CreateSubscription("install-ok", "https://push.example.test/ok", accountId, NotificationChannel.OrderWarehousemanActions));
        var deliveryClient = new FakeWebPushDeliveryClient();
        var dispatcher = CreateDispatcher(
            subscriptions,
            deliveryClient,
            new SelectiveWebPushEndpointPolicy(rejectedEndpoint));

        var result = await dispatcher.Dispatch(
            new OrderActionRequiredPushDispatchRequest(
                OrderActionRequiredPushChannelNames.WarehousemanActions,
                Guid.NewGuid(),
                "WarehousemanTaskAssigned",
                "Masz nowe zadanie magazynowe",
                "Otworz Remodul, aby zobaczyc szczegoly.",
                "/tasks/order-1",
                [accountId],
                "history-789"),
            CancellationToken.None);

        Assert.Equal(1, result.SentCount);
        Assert.Equal(0, result.GoneCount);
        Assert.Equal(1, result.FailedCount);
        Assert.DoesNotContain(deliveryClient.Attempts, x => x.Endpoint == rejectedEndpoint);
        Assert.Contains(deliveryClient.Attempts, x => x.Endpoint == "https://push.example.test/ok");
        Assert.Contains("install-rejected", subscriptions.DeactivatedInstallationIds);
    }

    private static OrderActionRequiredPushDispatcher CreateDispatcher(
        FakeWebPushSubscriptionRepository subscriptions,
        FakeWebPushDeliveryClient deliveryClient,
        IWebPushEndpointPolicy? endpointPolicy = null)
        => new(
            subscriptions,
            deliveryClient,
            endpointPolicy ?? new AllowAllWebPushEndpointPolicy(),
            new FakeTimeProvider(new DateTimeOffset(2026, 5, 13, 8, 0, 0, TimeSpan.Zero)),
            NullLogger<OrderActionRequiredPushDispatcher>.Instance,
            Options.Create(new DispatchReleaseNotificationOptions { SubscriptionFreshnessDays = 30 }));

    private static WebPushSubscription CreateSubscription(
        string installationId,
        string endpoint,
        Guid accountId,
        NotificationChannel channel)
        => new(
            InstallationId: installationId,
            Endpoint: endpoint,
            P256Dh: "key-p256dh",
            Auth: "key-auth",
            ExpirationTimeUtc: null,
            Channels: [channel],
            IsActive: true,
            AccountId: accountId,
            CreatedAtUtc: new DateTimeOffset(2026, 5, 13, 8, 0, 0, TimeSpan.Zero),
            UpdatedAtUtc: new DateTimeOffset(2026, 5, 13, 8, 0, 0, TimeSpan.Zero),
            DeactivatedAtUtc: null);

    private sealed class FakeWebPushSubscriptionRepository(params WebPushSubscription[] subscriptions) : IWebPushSubscriptionRepository
    {
        private readonly Dictionary<string, WebPushSubscription> _subscriptions = subscriptions.ToDictionary(x => x.InstallationId, StringComparer.Ordinal);

        public NotificationChannel? LastAccountDispatchChannel { get; private set; }
        public IReadOnlyList<Guid> LastAccountDispatchAccountIds { get; private set; } = [];
        public List<string> DeactivatedInstallationIds { get; } = [];

        public Task UpsertAndDeactivateEndpointDuplicates(WebPushSubscription subscription, DateTimeOffset deactivatedAtUtc, CancellationToken cancellationToken)
        {
            _subscriptions[subscription.InstallationId] = subscription;
            return Task.CompletedTask;
        }

        public Task<WebPushSubscription?> GetByInstallationId(string installationId, CancellationToken cancellationToken)
            => Task.FromResult(_subscriptions.TryGetValue(installationId, out var subscription) ? subscription : null);

        public Task PruneDispatchCandidates(DateTimeOffset freshSinceUtc, DateTimeOffset deactivatedAtUtc, CancellationToken cancellationToken)
            => Task.CompletedTask;

        public Task<IReadOnlyList<WebPushSubscription>> ListDispatchCandidatesBatch(
            NotificationChannel channel,
            string releaseId,
            int dispatchAttemptNumber,
            DateTimeOffset freshSinceUtc,
            int take,
            CancellationToken cancellationToken)
            => Task.FromResult<IReadOnlyList<WebPushSubscription>>([]);

        public Task<IReadOnlyList<WebPushSubscription>> ListActiveAccountDispatchCandidates(
            NotificationChannel channel,
            IReadOnlyCollection<Guid> accountIds,
            DateTimeOffset freshSinceUtc,
            int take,
            CancellationToken cancellationToken)
        {
            LastAccountDispatchChannel = channel;
            LastAccountDispatchAccountIds = accountIds.ToList();
            var candidates = _subscriptions.Values
                .Where(x => x.IsActive
                            && x.UpdatedAtUtc >= freshSinceUtc
                            && x.AccountId.HasValue
                            && accountIds.Contains(x.AccountId.Value)
                            && x.Channels.Contains(channel))
                .OrderBy(x => x.InstallationId, StringComparer.Ordinal)
                .Take(take)
                .ToList();

            return Task.FromResult<IReadOnlyList<WebPushSubscription>>(candidates);
        }

        public Task Deactivate(string installationId, DateTimeOffset deactivatedAtUtc, CancellationToken cancellationToken)
        {
            DeactivatedInstallationIds.Add(installationId);
            if (_subscriptions.TryGetValue(installationId, out var subscription))
            {
                _subscriptions[installationId] = subscription with
                {
                    IsActive = false,
                    DeactivatedAtUtc = deactivatedAtUtc,
                    UpdatedAtUtc = deactivatedAtUtc,
                };
            }

            return Task.CompletedTask;
        }

        public Task Deactivate(
            string installationId,
            Guid accountId,
            DateTimeOffset deactivatedAtUtc,
            CancellationToken cancellationToken)
        {
            if (_subscriptions.TryGetValue(installationId, out var subscription)
                && subscription.AccountId == accountId)
            {
                DeactivatedInstallationIds.Add(installationId);
                _subscriptions[installationId] = subscription with
                {
                    IsActive = false,
                    DeactivatedAtUtc = deactivatedAtUtc,
                    UpdatedAtUtc = deactivatedAtUtc,
                };
            }

            return Task.CompletedTask;
        }
    }

    private sealed class FakeWebPushDeliveryClient : IWebPushDeliveryClient
    {
        private readonly Dictionary<string, WebPushDeliveryResult> _results = new(StringComparer.Ordinal);
        private readonly Dictionary<string, Exception> _exceptions = new(StringComparer.Ordinal);

        public List<WebPushDeliveryRequest> Attempts { get; } = [];

        public void SetResult(string endpoint, WebPushDeliveryResult result)
        {
            _exceptions.Remove(endpoint);
            _results[endpoint] = result;
        }

        public void SetException(string endpoint, Exception exception)
        {
            _results.Remove(endpoint);
            _exceptions[endpoint] = exception;
        }

        public Task<WebPushDeliveryResult> SendNotification(WebPushDeliveryRequest request, CancellationToken cancellationToken)
        {
            Attempts.Add(request);
            if (_exceptions.TryGetValue(request.Endpoint, out var exception))
            {
                throw exception;
            }

            return Task.FromResult(_results.TryGetValue(request.Endpoint, out var result)
                ? result
                : WebPushDeliveryResult.Success());
        }
    }

    private sealed class FakeTimeProvider(DateTimeOffset now) : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => now;
    }

    private sealed class AllowAllWebPushEndpointPolicy : IWebPushEndpointPolicy
    {
        public Task<WebPushEndpointPolicyResult> Validate(string endpoint, CancellationToken cancellationToken)
            => Task.FromResult(WebPushEndpointPolicyResult.Allowed(endpoint));
    }

    private sealed class SelectiveWebPushEndpointPolicy(string rejectedEndpoint) : IWebPushEndpointPolicy
    {
        public Task<WebPushEndpointPolicyResult> Validate(string endpoint, CancellationToken cancellationToken)
            => Task.FromResult(string.Equals(endpoint, rejectedEndpoint, StringComparison.Ordinal)
                ? WebPushEndpointPolicyResult.NotAllowed()
                : WebPushEndpointPolicyResult.Allowed(endpoint));
    }
}
