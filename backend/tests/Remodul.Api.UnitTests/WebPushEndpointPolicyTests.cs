using System.Net;
using Remodul.Notifications.Infrastructure;

namespace Remodul.Api.UnitTests;

public sealed class WebPushEndpointPolicyTests
{
    [Fact]
    public async Task Allows_exact_host_and_wildcard_subdomains_only()
    {
        var policy = CreatePolicy(["push.example.test", "*.push.apple.com"]);

        Assert.True((await policy.Validate("https://push.example.test/subscriptions/a", CancellationToken.None)).IsAllowed);
        Assert.True((await policy.Validate("https://gateway.push.apple.com/3/device/a", CancellationToken.None)).IsAllowed);
        Assert.False((await policy.Validate("https://push.apple.com/3/device/a", CancellationToken.None)).IsAllowed);
        Assert.False((await policy.Validate("https://evilpush.apple.com/3/device/a", CancellationToken.None)).IsAllowed);
    }

    [Fact]
    public async Task Normalizes_idn_and_host_case_before_allowlist_matching()
    {
        var policy = CreatePolicy(["xn--bcher-kva.example"]);

        var result = await policy.Validate("https://BÜCHER.example/subscriptions/a", CancellationToken.None);

        Assert.True(result.IsAllowed);
    }

    [Theory]
    [InlineData("http://push.example.test/subscriptions/a")]
    [InlineData("https://user:pass@push.example.test/subscriptions/a")]
    [InlineData("https://localhost/subscriptions/a")]
    [InlineData("https://127.0.0.1/subscriptions/a")]
    [InlineData("https://169.254.169.254/subscriptions/a")]
    [InlineData("https://[fc00::1]/subscriptions/a")]
    [InlineData("https://[fe80::1]/subscriptions/a")]
    [InlineData("https://evil.example.test/subscriptions/a")]
    public async Task Rejects_endpoints_outside_the_web_push_policy(string endpoint)
    {
        var policy = CreatePolicy(["push.example.test", "*.push.apple.com"]);

        var result = await policy.Validate(endpoint, CancellationToken.None);

        Assert.False(result.IsAllowed);
        Assert.Equal("NOTIFICATIONS_PUSH_ENDPOINT_NOT_ALLOWED", result.ErrorCode);
    }

    [Fact]
    public async Task Rejects_allowed_hostname_when_dns_resolves_to_private_ip()
    {
        var resolver = new FakeWebPushDnsResolver();
        resolver.Set("push.example.test", IPAddress.Parse("10.0.0.5"));
        var policy = CreatePolicy(["push.example.test"], resolver);

        var result = await policy.Validate("https://push.example.test/subscriptions/a", CancellationToken.None);

        Assert.False(result.IsAllowed);
        Assert.Equal("NOTIFICATIONS_PUSH_ENDPOINT_NOT_ALLOWED", result.ErrorCode);
    }

    private static WebPushEndpointPolicy CreatePolicy(
        string[] allowedHosts,
        FakeWebPushDnsResolver? resolver = null)
        => new(
            new NotificationsWebPushOptions { AllowedEndpointHosts = allowedHosts },
            resolver ?? new FakeWebPushDnsResolver());

    private sealed class FakeWebPushDnsResolver : IWebPushDnsResolver
    {
        private readonly Dictionary<string, IReadOnlyList<IPAddress>> _addresses = new(StringComparer.OrdinalIgnoreCase);

        public void Set(string host, params IPAddress[] addresses)
            => _addresses[host] = addresses;

        public Task<IReadOnlyList<IPAddress>> GetHostAddresses(string host, CancellationToken cancellationToken)
            => Task.FromResult(_addresses.TryGetValue(host, out var addresses)
                ? addresses
                : [IPAddress.Parse("203.0.113.10")]);
    }
}
