using System.Globalization;
using System.Net;
using Remodul.Notifications.Application.Ports;

namespace Remodul.Notifications.Infrastructure;

public interface IWebPushDnsResolver
{
    Task<IReadOnlyList<IPAddress>> GetHostAddresses(string host, CancellationToken cancellationToken);
}

public sealed class SystemWebPushDnsResolver : IWebPushDnsResolver
{
    public async Task<IReadOnlyList<IPAddress>> GetHostAddresses(string host, CancellationToken cancellationToken)
        => await Dns.GetHostAddressesAsync(host, cancellationToken);
}

public sealed class TestWebPushDnsResolver : IWebPushDnsResolver
{
    private static readonly IPAddress DocumentationAddress = IPAddress.Parse("203.0.113.10");

    public Task<IReadOnlyList<IPAddress>> GetHostAddresses(string host, CancellationToken cancellationToken)
        => Task.FromResult<IReadOnlyList<IPAddress>>([DocumentationAddress]);
}

public sealed class WebPushEndpointPolicy(
    NotificationsWebPushOptions options,
    IWebPushDnsResolver dnsResolver) : IWebPushEndpointPolicy
{
    private readonly NotificationsWebPushOptions _options = options;
    private readonly IWebPushDnsResolver _dnsResolver = dnsResolver;

    public async Task<WebPushEndpointPolicyResult> Validate(string endpoint, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(endpoint)
            || !Uri.TryCreate(endpoint.Trim(), UriKind.Absolute, out var uri)
            || !string.Equals(uri.Scheme, Uri.UriSchemeHttps, StringComparison.OrdinalIgnoreCase)
            || string.IsNullOrWhiteSpace(uri.Host)
            || !string.IsNullOrEmpty(uri.UserInfo))
        {
            return WebPushEndpointPolicyResult.NotAllowed();
        }

        var host = NormalizeHost(uri);
        if (string.IsNullOrWhiteSpace(host) || !IsHostAllowed(host))
        {
            return WebPushEndpointPolicyResult.NotAllowed();
        }

        if (IPAddress.TryParse(host, out var literalAddress))
        {
            return IsDisallowedAddress(literalAddress)
                ? WebPushEndpointPolicyResult.NotAllowed()
                : WebPushEndpointPolicyResult.Allowed(endpoint.Trim());
        }

        IReadOnlyList<IPAddress> resolvedAddresses;
        try
        {
            resolvedAddresses = await _dnsResolver.GetHostAddresses(host, cancellationToken);
        }
        catch
        {
            return WebPushEndpointPolicyResult.NotAllowed();
        }

        if (resolvedAddresses.Count == 0 || resolvedAddresses.Any(IsDisallowedAddress))
        {
            return WebPushEndpointPolicyResult.NotAllowed();
        }

        return WebPushEndpointPolicyResult.Allowed(endpoint.Trim());
    }

    private bool IsHostAllowed(string host)
        => _options.AllowedEndpointHosts
            .Select(NormalizeConfiguredHost)
            .Where(x => !string.IsNullOrWhiteSpace(x))
            .Any(pattern => HostMatchesPattern(host, pattern));

    private static bool HostMatchesPattern(string host, string pattern)
    {
        if (!pattern.StartsWith("*.", StringComparison.Ordinal))
        {
            return string.Equals(host, pattern, StringComparison.Ordinal);
        }

        var suffix = pattern[1..];
        return host.Length > suffix.Length && host.EndsWith(suffix, StringComparison.Ordinal);
    }

    private static string NormalizeConfiguredHost(string host)
    {
        var trimmed = host.Trim().TrimEnd('.').ToLower(CultureInfo.InvariantCulture);
        if (string.IsNullOrWhiteSpace(trimmed))
        {
            return string.Empty;
        }

        if (trimmed.StartsWith("*.", StringComparison.Ordinal))
        {
            var suffix = NormalizeDnsHost(trimmed[2..]);
            return string.IsNullOrWhiteSpace(suffix) || suffix.Contains('*', StringComparison.Ordinal)
                ? string.Empty
                : $"*.{suffix}";
        }

        return trimmed.Contains('*', StringComparison.Ordinal)
            ? string.Empty
            : NormalizeDnsHost(trimmed);
    }

    private static string NormalizeHost(Uri uri)
    {
        var host = IPAddress.TryParse(uri.Host, out _)
            ? uri.Host
            : uri.IdnHost;

        return NormalizeDnsHost(host);
    }

    private static string NormalizeDnsHost(string host)
        => host.Trim().TrimEnd('.').ToLower(CultureInfo.InvariantCulture);

    private static bool IsDisallowedAddress(IPAddress address)
    {
        if (address.IsIPv4MappedToIPv6)
        {
            address = address.MapToIPv4();
        }

        if (IPAddress.IsLoopback(address)
            || Equals(address, IPAddress.Any)
            || Equals(address, IPAddress.None)
            || Equals(address, IPAddress.IPv6Any)
            || Equals(address, IPAddress.IPv6None)
            || address.IsIPv6Multicast
            || address.IsIPv6LinkLocal
            || address.IsIPv6SiteLocal)
        {
            return true;
        }

        var bytes = address.GetAddressBytes();
        return address.AddressFamily switch
        {
            System.Net.Sockets.AddressFamily.InterNetwork => IsDisallowedIPv4(bytes),
            System.Net.Sockets.AddressFamily.InterNetworkV6 => IsDisallowedIPv6(bytes),
            _ => true,
        };
    }

    private static bool IsDisallowedIPv4(byte[] bytes)
        => bytes[0] switch
        {
            0 => true,
            10 => true,
            100 when bytes[1] is >= 64 and <= 127 => true,
            127 => true,
            169 when bytes[1] == 254 => true,
            172 when bytes[1] is >= 16 and <= 31 => true,
            192 when bytes[1] == 168 => true,
            >= 224 => true,
            _ => false,
        };

    private static bool IsDisallowedIPv6(byte[] bytes)
        => (bytes[0] & 0xfe) == 0xfc;
}
