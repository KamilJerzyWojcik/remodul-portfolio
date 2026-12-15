using Remodul.Notifications.Application.Ports;
using Remodul.Notifications.Application.Releases;
using Remodul.Notifications.Application.WebPush;
using Remodul.Notifications.Domain;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;

namespace Remodul.Api.UnitTests;

public sealed class DispatchReleaseNotificationTests
{
    [Fact]
    public async Task Handle_retry_skips_installations_already_sent_in_previous_attempt()
    {
        var release = CreateRelease();
        var releases = new FakeReleasePublicationRepository(release);
        var subscriptions = new FakeWebPushSubscriptionRepository(
            releases,
            CreateSubscription("install-a", "https://push.example.test/subscriptions/a"),
            CreateSubscription("install-b", "https://push.example.test/subscriptions/b"));
        var deliveryClient = new FakeWebPushDeliveryClient();
        deliveryClient.SetResult("https://push.example.test/subscriptions/a", WebPushDeliveryResult.Success());
        deliveryClient.SetResult("https://push.example.test/subscriptions/b", WebPushDeliveryResult.Failure(500));

        var firstHandler = new DispatchReleaseNotification(
            releases,
            subscriptions,
            deliveryClient,
            new AllowAllWebPushEndpointPolicy(),
            new FakeTimeProvider(new DateTimeOffset(2026, 4, 9, 8, 0, 0, TimeSpan.Zero)),
            NullLogger<DispatchReleaseNotification>.Instance,
            Options.Create(new DispatchReleaseNotificationOptions { BatchSize = 10 }));

        var firstResult = await firstHandler.Handle(release.ReleaseId, CancellationToken.None);

        deliveryClient.SetResult("https://push.example.test/subscriptions/b", WebPushDeliveryResult.Success());

        var secondHandler = new DispatchReleaseNotification(
            releases,
            subscriptions,
            deliveryClient,
            new AllowAllWebPushEndpointPolicy(),
            new FakeTimeProvider(new DateTimeOffset(2026, 4, 9, 8, 5, 0, TimeSpan.Zero)),
            NullLogger<DispatchReleaseNotification>.Instance,
            Options.Create(new DispatchReleaseNotificationOptions { BatchSize = 10 }));

        var secondResult = await secondHandler.Handle(release.ReleaseId, CancellationToken.None);

        Assert.Equal(ReleaseDispatchStatus.RetryScheduled, firstResult.State!.Status);
        Assert.Equal(ReleaseDispatchStatus.Succeeded, secondResult.State!.Status);
        Assert.Equal(1, deliveryClient.Attempts.Count(x => x.Endpoint == "https://push.example.test/subscriptions/a"));
        Assert.Equal(2, deliveryClient.Attempts.Count(x => x.Endpoint == "https://push.example.test/subscriptions/b"));
        Assert.Equal(2, secondResult.State.SentCount);
        Assert.Equal(0, secondResult.State.FailedCount);
    }

    [Fact]
    public async Task Handle_retry_retries_failed_installation_even_when_attempts_share_the_same_timestamp()
    {
        var fixedNow = new DateTimeOffset(2026, 4, 9, 8, 0, 0, TimeSpan.Zero);
        var release = CreateRelease();
        var releases = new FakeReleasePublicationRepository(release);
        var subscriptions = new FakeWebPushSubscriptionRepository(
            releases,
            CreateSubscription("install-a", "https://push.example.test/subscriptions/a"),
            CreateSubscription("install-b", "https://push.example.test/subscriptions/b"));
        var deliveryClient = new FakeWebPushDeliveryClient();
        deliveryClient.SetResult("https://push.example.test/subscriptions/a", WebPushDeliveryResult.Success());
        deliveryClient.SetResult("https://push.example.test/subscriptions/b", WebPushDeliveryResult.Failure(500));

        var firstHandler = new DispatchReleaseNotification(
            releases,
            subscriptions,
            deliveryClient,
            new AllowAllWebPushEndpointPolicy(),
            new FakeTimeProvider(fixedNow),
            NullLogger<DispatchReleaseNotification>.Instance,
            Options.Create(new DispatchReleaseNotificationOptions { BatchSize = 10 }));

        var firstResult = await firstHandler.Handle(release.ReleaseId, CancellationToken.None);

        deliveryClient.SetResult("https://push.example.test/subscriptions/b", WebPushDeliveryResult.Success());

        var secondHandler = new DispatchReleaseNotification(
            releases,
            subscriptions,
            deliveryClient,
            new AllowAllWebPushEndpointPolicy(),
            new FakeTimeProvider(fixedNow),
            NullLogger<DispatchReleaseNotification>.Instance,
            Options.Create(new DispatchReleaseNotificationOptions { BatchSize = 10 }));

        var secondResult = await secondHandler.Handle(release.ReleaseId, CancellationToken.None);

        Assert.Equal(ReleaseDispatchStatus.RetryScheduled, firstResult.State!.Status);
        Assert.Equal(ReleaseDispatchStatus.Succeeded, secondResult.State!.Status);
        Assert.Equal(1, deliveryClient.Attempts.Count(x => x.Endpoint == "https://push.example.test/subscriptions/a"));
        Assert.Equal(2, deliveryClient.Attempts.Count(x => x.Endpoint == "https://push.example.test/subscriptions/b"));
        Assert.Equal(2, secondResult.State.SentCount);
        Assert.Equal(0, secondResult.State.FailedCount);
    }

    [Fact]
    public async Task Handle_continues_dispatch_when_one_delivery_throws()
    {
        var release = CreateRelease();
        var releases = new FakeReleasePublicationRepository(release);
        var subscriptions = new FakeWebPushSubscriptionRepository(
            releases,
            CreateSubscription("install-a", "https://push.example.test/subscriptions/a"),
            CreateSubscription("install-b", "https://push.example.test/subscriptions/b"),
            CreateSubscription("install-c", "https://push.example.test/subscriptions/c"));
        var deliveryClient = new FakeWebPushDeliveryClient();
        deliveryClient.SetException("https://push.example.test/subscriptions/a", new InvalidOperationException("boom"));
        deliveryClient.SetResult("https://push.example.test/subscriptions/b", WebPushDeliveryResult.Success());
        deliveryClient.SetResult("https://push.example.test/subscriptions/c", WebPushDeliveryResult.Failure(410));

        var handler = new DispatchReleaseNotification(
            releases,
            subscriptions,
            deliveryClient,
            new AllowAllWebPushEndpointPolicy(),
            new FakeTimeProvider(new DateTimeOffset(2026, 4, 9, 8, 0, 0, TimeSpan.Zero)),
            NullLogger<DispatchReleaseNotification>.Instance,
            Options.Create(new DispatchReleaseNotificationOptions { BatchSize = 10 }));

        var result = await handler.Handle(release.ReleaseId, CancellationToken.None);

        Assert.Equal(ReleaseDispatchStatus.RetryScheduled, result.State!.Status);
        Assert.Equal(3, deliveryClient.Attempts.Count);
        Assert.Contains(deliveryClient.Attempts, x => x.Endpoint == "https://push.example.test/subscriptions/b");
        Assert.Contains(deliveryClient.Attempts, x => x.Endpoint == "https://push.example.test/subscriptions/c");
        Assert.Contains(subscriptions.DeactivatedInstallationIds, x => x == "install-c");
        Assert.Equal(1, result.State.SentCount);
        Assert.Equal(1, result.State.GoneCount);
        Assert.Equal(1, result.State.FailedCount);
    }

    [Fact]
    public async Task Handle_deactivates_endpoint_rejected_by_policy_without_sending_to_it()
    {
        var release = CreateRelease();
        var releases = new FakeReleasePublicationRepository(release);
        var rejectedEndpoint = "https://169.254.169.254/subscriptions/metadata";
        var subscriptions = new FakeWebPushSubscriptionRepository(
            releases,
            CreateSubscription("install-rejected", rejectedEndpoint),
            CreateSubscription("install-ok", "https://push.example.test/subscriptions/ok"));
        var deliveryClient = new FakeWebPushDeliveryClient();
        var endpointPolicy = new SelectiveWebPushEndpointPolicy(rejectedEndpoint);

        var handler = new DispatchReleaseNotification(
            releases,
            subscriptions,
            deliveryClient,
            endpointPolicy,
            new FakeTimeProvider(new DateTimeOffset(2026, 4, 9, 8, 0, 0, TimeSpan.Zero)),
            NullLogger<DispatchReleaseNotification>.Instance,
            Options.Create(new DispatchReleaseNotificationOptions { BatchSize = 10 }));

        var result = await handler.Handle(release.ReleaseId, CancellationToken.None);

        Assert.Equal(ReleaseDispatchStatus.Succeeded, result.State!.Status);
        Assert.Equal(1, result.State.SentCount);
        Assert.Equal(0, result.State.GoneCount);
        Assert.Equal(1, result.State.FailedCount);
        Assert.DoesNotContain(deliveryClient.Attempts, x => x.Endpoint == rejectedEndpoint);
        Assert.Contains(deliveryClient.Attempts, x => x.Endpoint == "https://push.example.test/subscriptions/ok");
        Assert.Contains(subscriptions.DeactivatedInstallationIds, x => x == "install-rejected");

        var delivery = releases.DeliveryResults["install-rejected"];
        Assert.Equal(ReleaseDeliveryStatus.Failed, delivery.Status);
        Assert.Equal("ENDPOINT_NOT_ALLOWED", delivery.LastError);
    }

    [Fact]
    public async Task Handle_reads_all_candidates_in_batches_until_release_is_drained()
    {
        var release = CreateRelease();
        var releases = new FakeReleasePublicationRepository(release);
        var subscriptions = Enumerable.Range(0, 25)
            .Select(index => CreateSubscription(
                $"install-{index:D2}",
                $"https://push.example.test/subscriptions/{index:D2}"))
            .ToArray();
        var subscriptionRepository = new FakeWebPushSubscriptionRepository(releases, subscriptions);
        var deliveryClient = new FakeWebPushDeliveryClient();

        foreach (var subscription in subscriptions)
        {
            deliveryClient.SetResult(subscription.Endpoint, WebPushDeliveryResult.Success());
        }

        var handler = new DispatchReleaseNotification(
            releases,
            subscriptionRepository,
            deliveryClient,
            new AllowAllWebPushEndpointPolicy(),
            new FakeTimeProvider(new DateTimeOffset(2026, 4, 9, 8, 0, 0, TimeSpan.Zero)),
            NullLogger<DispatchReleaseNotification>.Instance,
            Options.Create(new DispatchReleaseNotificationOptions { BatchSize = 10 }));

        var result = await handler.Handle(release.ReleaseId, CancellationToken.None);

        Assert.Equal(ReleaseDispatchStatus.Succeeded, result.State!.Status);
        Assert.Equal(25, result.State.SentCount);
        Assert.Equal(25, deliveryClient.Attempts.Count);
        Assert.Equal([10, 10, 5, 0], subscriptionRepository.BatchSizes);
    }

    [Fact]
    public async Task Handle_logs_delivery_diagnostics_without_exposing_raw_endpoint()
    {
        var release = CreateRelease();
        var releases = new FakeReleasePublicationRepository(release);
        var subscriptions = new FakeWebPushSubscriptionRepository(
            releases,
            CreateSubscription("install-ok", "https://push.example.test/subscriptions/ok"),
            CreateSubscription("install-gone", "https://push.example.test/subscriptions/gone"));
        var deliveryClient = new FakeWebPushDeliveryClient();
        deliveryClient.SetResult("https://push.example.test/subscriptions/ok", WebPushDeliveryResult.Success());
        deliveryClient.SetResult("https://push.example.test/subscriptions/gone", WebPushDeliveryResult.Failure(410));
        var logger = new RecordingLogger<DispatchReleaseNotification>();

        var handler = new DispatchReleaseNotification(
            releases,
            subscriptions,
            deliveryClient,
            new AllowAllWebPushEndpointPolicy(),
            new FakeTimeProvider(new DateTimeOffset(2026, 4, 9, 8, 0, 0, TimeSpan.Zero)),
            logger,
            Options.Create(new DispatchReleaseNotificationOptions { BatchSize = 10 }));

        await handler.Handle(release.ReleaseId, CancellationToken.None);

        var deliveryLogs = logger.Entries
            .Where(entry => entry.Message.Contains("Release delivery diagnostic", StringComparison.Ordinal))
            .ToList();

        Assert.Equal(2, deliveryLogs.Count);
        Assert.All(deliveryLogs, entry =>
        {
            Assert.Contains("ReleaseId", entry.State.Keys);
            Assert.Contains("InstallationId", entry.State.Keys);
            Assert.Contains("Attempt", entry.State.Keys);
            Assert.Contains("Result", entry.State.Keys);
            Assert.Contains("StatusCode", entry.State.Keys);
            Assert.Contains("EndpointHash", entry.State.Keys);
            Assert.DoesNotContain("https://push.example.test/subscriptions/", entry.Message, StringComparison.Ordinal);
            Assert.False(string.IsNullOrWhiteSpace(entry.State["EndpointHash"]?.ToString()));
        });
    }

    [Fact]
    public async Task Handle_prunes_stale_and_duplicate_subscriptions_before_dispatch_without_delivery_results()
    {
        var release = CreateRelease();
        var releases = new FakeReleasePublicationRepository(release);
        var now = new DateTimeOffset(2026, 4, 21, 10, 0, 0, TimeSpan.Zero);
        var duplicateEndpoint = "https://push.example.test/subscriptions/duplicate";
        var subscriptions = new FakeWebPushSubscriptionRepository(
            releases,
            CreateSubscription("install-duplicate-old", duplicateEndpoint) with
            {
                CreatedAtUtc = now.AddDays(-10),
                UpdatedAtUtc = now.AddDays(-2),
            },
            CreateSubscription("install-duplicate-current", duplicateEndpoint) with
            {
                CreatedAtUtc = now.AddDays(-5),
                UpdatedAtUtc = now.AddHours(-1),
            },
            CreateSubscription("install-stale", "https://push.example.test/subscriptions/stale") with
            {
                CreatedAtUtc = now.AddDays(-60),
                UpdatedAtUtc = now.AddDays(-31),
            },
            CreateSubscription("install-fresh", "https://push.example.test/subscriptions/fresh") with
            {
                CreatedAtUtc = now.AddDays(-1),
                UpdatedAtUtc = now.AddHours(-2),
            });
        var deliveryClient = new FakeWebPushDeliveryClient();

        var handler = new DispatchReleaseNotification(
            releases,
            subscriptions,
            deliveryClient,
            new AllowAllWebPushEndpointPolicy(),
            new FakeTimeProvider(now),
            NullLogger<DispatchReleaseNotification>.Instance,
            Options.Create(new DispatchReleaseNotificationOptions { BatchSize = 10, SubscriptionFreshnessDays = 30 }));

        var result = await handler.Handle(release.ReleaseId, CancellationToken.None);

        Assert.Equal(ReleaseDispatchStatus.Succeeded, result.State!.Status);
        Assert.Equal(2, result.State.SentCount);
        Assert.Equal(0, result.State.GoneCount);
        Assert.Equal(0, result.State.FailedCount);
        Assert.Single(subscriptions.PruneCalls);
        Assert.Equal(now.AddDays(-30), subscriptions.PruneCalls[0].FreshSinceUtc);
        Assert.Equal(now, subscriptions.PruneCalls[0].DeactivatedAtUtc);
        Assert.Equal(
            [
                "https://push.example.test/subscriptions/duplicate",
                "https://push.example.test/subscriptions/fresh",
            ],
            deliveryClient.Attempts.Select(x => x.Endpoint).Order(StringComparer.Ordinal).ToArray());
        Assert.Contains(subscriptions.DeactivatedInstallationIds, x => x == "install-duplicate-old");
        Assert.Contains(subscriptions.DeactivatedInstallationIds, x => x == "install-stale");
        Assert.DoesNotContain(releases.DeliveryResults.Keys, x => x == "install-duplicate-old");
        Assert.DoesNotContain(releases.DeliveryResults.Keys, x => x == "install-stale");
    }

    private static ReleaseAnnouncement CreateRelease()
        => new(
            ReleaseId: "pwa-2026-04-09-0800-abcd1234",
            GitSha: "abcd1234",
            BuiltAtUtc: new DateTimeOffset(2026, 4, 9, 8, 0, 0, TimeSpan.Zero),
            Title: "Nowa wersja Remodul",
            Body: "Dotknij, aby otworzyć aktualną wersję aplikacji.",
            Url: "/login",
            PublishedAtUtc: new DateTimeOffset(2026, 4, 9, 8, 0, 0, TimeSpan.Zero),
            PublishedByAccountId: null);

    private static WebPushSubscription CreateSubscription(string installationId, string endpoint)
        => new(
            InstallationId: installationId,
            Endpoint: endpoint,
            P256Dh: "key-p256dh",
            Auth: "key-auth",
            ExpirationTimeUtc: null,
            Channels: [NotificationChannel.AppRelease],
            IsActive: true,
            AccountId: null,
            CreatedAtUtc: new DateTimeOffset(2026, 4, 9, 8, 0, 0, TimeSpan.Zero),
            UpdatedAtUtc: new DateTimeOffset(2026, 4, 9, 8, 0, 0, TimeSpan.Zero),
            DeactivatedAtUtc: null);

    private sealed class FakeReleasePublicationRepository(ReleaseAnnouncement release) : IReleasePublicationRepository
    {
        private readonly ReleaseAnnouncement _release = release;
        private readonly Dictionary<string, DeliveryRecord> _deliveryResults = new(StringComparer.Ordinal);
        private ReleaseDispatchState _state = new(
            release.ReleaseId,
            ReleaseDispatchStatus.Queued,
            0,
            0,
            0,
            0,
            LastAttemptAtUtc: null,
            LastError: null);

        public IReadOnlyDictionary<string, DeliveryRecord> DeliveryResults => _deliveryResults;

        public Task<ReleaseDispatchState> Enqueue(ReleaseAnnouncement releaseAnnouncement, CancellationToken cancellationToken)
            => Task.FromResult(_state);

        public Task<ReleaseAnnouncement?> GetAnnouncement(string releaseId, CancellationToken cancellationToken)
            => Task.FromResult(releaseId == _release.ReleaseId ? _release : null);

        public Task<ReleaseDispatchState?> GetStatus(string releaseId, CancellationToken cancellationToken)
            => Task.FromResult(releaseId == _release.ReleaseId ? _state : null);

        public Task<ReleaseDispatchState?> TryStartDispatch(
            string releaseId,
            DateTimeOffset startedAtUtc,
            DateTimeOffset leaseExpiresAtUtc,
            CancellationToken cancellationToken)
        {
            if (releaseId != _release.ReleaseId || _state.Status == ReleaseDispatchStatus.Processing)
            {
                return Task.FromResult<ReleaseDispatchState?>(null);
            }

            _state = _state with
            {
                Status = ReleaseDispatchStatus.Processing,
                AttemptCount = _state.AttemptCount + 1,
                LastAttemptAtUtc = startedAtUtc,
                LastError = null,
            };

            return Task.FromResult<ReleaseDispatchState?>(_state);
        }

        public Task RecordDeliveryResult(
            string releaseId,
            string installationId,
            ReleaseDeliveryStatus status,
            int dispatchAttemptNumber,
            DateTimeOffset attemptedAtUtc,
            string? lastError,
            CancellationToken cancellationToken)
        {
            _deliveryResults[installationId] = new DeliveryRecord(status, dispatchAttemptNumber, attemptedAtUtc, lastError);
            return Task.CompletedTask;
        }

        public Task<ReleaseDispatchState> FinishDispatch(
            string releaseId,
            ReleaseDispatchStatus status,
            string? lastError,
            CancellationToken cancellationToken)
        {
            _state = new ReleaseDispatchState(
                _release.ReleaseId,
                status,
                _state.AttemptCount,
                _deliveryResults.Count(x => x.Value.Status == ReleaseDeliveryStatus.SentToPushService),
                _deliveryResults.Count(x => x.Value.Status == ReleaseDeliveryStatus.Gone),
                _deliveryResults.Count(x => x.Value.Status == ReleaseDeliveryStatus.Failed),
                _state.LastAttemptAtUtc,
                lastError);

            return Task.FromResult(_state);
        }

        public sealed record DeliveryRecord(
            ReleaseDeliveryStatus Status,
            int DispatchAttemptNumber,
            DateTimeOffset AttemptedAtUtc,
            string? LastError);
    }

    private sealed class FakeWebPushSubscriptionRepository(
        FakeReleasePublicationRepository releases,
        params WebPushSubscription[] subscriptions) : IWebPushSubscriptionRepository
    {
        private readonly FakeReleasePublicationRepository _releases = releases;
        private readonly Dictionary<string, WebPushSubscription> _subscriptions = subscriptions.ToDictionary(x => x.InstallationId, StringComparer.Ordinal);

        public List<int> BatchSizes { get; } = [];
        public List<string> DeactivatedInstallationIds { get; } = [];
        public List<PruneCall> PruneCalls { get; } = [];

        public Task UpsertAndDeactivateEndpointDuplicates(
            WebPushSubscription subscription,
            DateTimeOffset deactivatedAtUtc,
            CancellationToken cancellationToken)
        {
            _subscriptions[subscription.InstallationId] = subscription;
            return Task.CompletedTask;
        }

        public Task<WebPushSubscription?> GetByInstallationId(string installationId, CancellationToken cancellationToken)
            => Task.FromResult(_subscriptions.TryGetValue(installationId, out var subscription) ? subscription : null);

        public Task Delete(string installationId, CancellationToken cancellationToken)
        {
            _subscriptions.Remove(installationId);
            return Task.CompletedTask;
        }

        public Task PruneDispatchCandidates(
            DateTimeOffset freshSinceUtc,
            DateTimeOffset deactivatedAtUtc,
            CancellationToken cancellationToken)
        {
            PruneCalls.Add(new PruneCall(freshSinceUtc, deactivatedAtUtc));

            foreach (var stale in _subscriptions.Values.Where(x => x.IsActive && x.UpdatedAtUtc < freshSinceUtc).ToList())
            {
                DeactivateInMemory(stale.InstallationId, deactivatedAtUtc);
            }

            var olderDuplicates = _subscriptions.Values
                .Where(x => x.IsActive)
                .GroupBy(x => x.Endpoint, StringComparer.Ordinal)
                .SelectMany(group => group
                    .OrderByDescending(x => x.UpdatedAtUtc)
                    .ThenByDescending(x => x.CreatedAtUtc)
                    .ThenBy(x => x.InstallationId, StringComparer.Ordinal)
                    .Skip(1))
                .ToList();

            foreach (var duplicate in olderDuplicates)
            {
                DeactivateInMemory(duplicate.InstallationId, deactivatedAtUtc);
            }

            return Task.CompletedTask;
        }

        public Task<IReadOnlyList<WebPushSubscription>> ListDispatchCandidatesBatch(
            NotificationChannel channel,
            string releaseId,
            int dispatchAttemptNumber,
            DateTimeOffset freshSinceUtc,
            int take,
            CancellationToken cancellationToken)
        {
            var batch = _subscriptions.Values
                .Where(x => x.IsActive && x.UpdatedAtUtc >= freshSinceUtc && x.Channels.Contains(channel))
                .OrderBy(x => x.InstallationId, StringComparer.Ordinal)
                .Where(x => !_releases.DeliveryResults.TryGetValue(x.InstallationId, out var delivery)
                    || (delivery.Status != ReleaseDeliveryStatus.SentToPushService
                        && delivery.Status != ReleaseDeliveryStatus.Gone
                        && delivery.DispatchAttemptNumber < dispatchAttemptNumber))
                .Take(take)
                .ToList();

            BatchSizes.Add(batch.Count);
            return Task.FromResult<IReadOnlyList<WebPushSubscription>>(batch);
        }

        public Task<IReadOnlyList<WebPushSubscription>> ListActiveAccountDispatchCandidates(
            NotificationChannel channel,
            IReadOnlyCollection<Guid> accountIds,
            DateTimeOffset freshSinceUtc,
            int take,
            CancellationToken cancellationToken)
        {
            var batch = _subscriptions.Values
                .Where(x => x.IsActive
                            && x.UpdatedAtUtc >= freshSinceUtc
                            && x.AccountId.HasValue
                            && accountIds.Contains(x.AccountId.Value)
                            && x.Channels.Contains(channel))
                .OrderBy(x => x.InstallationId, StringComparer.Ordinal)
                .Take(take)
                .ToList();

            return Task.FromResult<IReadOnlyList<WebPushSubscription>>(batch);
        }

        public Task Deactivate(string installationId, DateTimeOffset deactivatedAtUtc, CancellationToken cancellationToken)
        {
            if (_subscriptions.TryGetValue(installationId, out var subscription))
            {
                _subscriptions[installationId] = subscription with
                {
                    IsActive = false,
                    UpdatedAtUtc = deactivatedAtUtc,
                    DeactivatedAtUtc = deactivatedAtUtc,
                };
            }

            DeactivatedInstallationIds.Add(installationId);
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
                _subscriptions[installationId] = subscription with
                {
                    IsActive = false,
                    UpdatedAtUtc = deactivatedAtUtc,
                    DeactivatedAtUtc = deactivatedAtUtc,
                };
                DeactivatedInstallationIds.Add(installationId);
            }

            return Task.CompletedTask;
        }

        private void DeactivateInMemory(string installationId, DateTimeOffset deactivatedAtUtc)
        {
            if (_subscriptions.TryGetValue(installationId, out var subscription))
            {
                _subscriptions[installationId] = subscription with
                {
                    IsActive = false,
                    UpdatedAtUtc = deactivatedAtUtc,
                    DeactivatedAtUtc = deactivatedAtUtc,
                };
            }

            DeactivatedInstallationIds.Add(installationId);
        }

        public sealed record PruneCall(DateTimeOffset FreshSinceUtc, DateTimeOffset DeactivatedAtUtc);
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

    private sealed class RecordingLogger<T> : ILogger<T>
    {
        public List<LogEntry> Entries { get; } = [];

        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;

        public bool IsEnabled(LogLevel logLevel) => true;

        public void Log<TState>(
            LogLevel logLevel,
            EventId eventId,
            TState state,
            Exception? exception,
            Func<TState, Exception?, string> formatter)
        {
            var structuredState = state as IEnumerable<KeyValuePair<string, object?>>
                ?? [];

            Entries.Add(new LogEntry(
                logLevel,
                formatter(state, exception),
                structuredState.ToDictionary(x => x.Key, x => x.Value, StringComparer.Ordinal),
                exception));
        }
    }

    private sealed record LogEntry(
        LogLevel LogLevel,
        string Message,
        IReadOnlyDictionary<string, object?> State,
        Exception? Exception);
}
