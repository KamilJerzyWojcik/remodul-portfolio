using Microsoft.AspNetCore.Hosting;

internal static class ApiSecurityRules
{
    private static readonly HashSet<string> LocalOnlyHosts = new(StringComparer.OrdinalIgnoreCase)
    {
        "localhost",
        "127.0.0.1",
        "[::1]",
        "::1",
        "api",
        "frontend",
        "host.docker.internal",
    };

    internal static void ValidateSecurityConfiguration(
        IWebHostEnvironment environment,
        bool allowUnsafeDefaultsInProduction,
        string? allowedHosts)
    {
        if (!environment.IsProduction() || allowUnsafeDefaultsInProduction)
            return;

        if (string.IsNullOrWhiteSpace(allowedHosts) || string.Equals(allowedHosts.Trim(), "*", StringComparison.Ordinal))
        {
            throw new InvalidOperationException(
                "Unsafe Production configuration: AllowedHosts must be restricted to explicit host names.");
        }

        if (ContainsWildcardHostPattern(allowedHosts))
        {
            throw new InvalidOperationException(
                "Unsafe Production configuration: AllowedHosts must not contain wildcard host patterns in Production.");
        }

        if (!ContainsExplicitRuntimeHost(allowedHosts))
        {
            throw new InvalidOperationException(
                "Unsafe Production configuration: AllowedHosts must include at least one explicit non-local runtime host.");
        }
    }

    private static bool ContainsWildcardHostPattern(string allowedHosts)
    {
        foreach (var rawHost in allowedHosts.Split(';', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
        {
            var normalizedHost = NormalizeAllowedHost(rawHost);
            if (string.IsNullOrWhiteSpace(normalizedHost))
                continue;

            if (normalizedHost.Contains('*', StringComparison.Ordinal))
                return true;
        }

        return false;
    }

    private static bool ContainsExplicitRuntimeHost(string allowedHosts)
    {
        foreach (var rawHost in allowedHosts.Split(';', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
        {
            var normalizedHost = NormalizeAllowedHost(rawHost);
            if (string.IsNullOrWhiteSpace(normalizedHost))
                continue;

            if (!LocalOnlyHosts.Contains(normalizedHost))
                return true;
        }

        return false;
    }

    private static string NormalizeAllowedHost(string allowedHost)
    {
        if (Uri.TryCreate(allowedHost, UriKind.Absolute, out var absoluteUri))
            return absoluteUri.Host;

        var trimmedHost = allowedHost.Trim().TrimEnd('/');
        if (trimmedHost.StartsWith("[", StringComparison.Ordinal))
        {
            var bracketIndex = trimmedHost.IndexOf(']');
            if (bracketIndex >= 0)
                return trimmedHost[..(bracketIndex + 1)];
        }

        var firstColonIndex = trimmedHost.IndexOf(':');
        if (firstColonIndex > 0 && trimmedHost.IndexOf(':', firstColonIndex + 1) < 0)
            return trimmedHost[..firstColonIndex];

        return trimmedHost;
    }
}
