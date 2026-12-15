namespace Remodul.Orders.Infrastructure.Persistence;

internal static class OrderForemanWorkflowResponsePaths
{
    internal static string? NormalizeStoredPath(string? storedPath)
        => string.IsNullOrWhiteSpace(storedPath)
            ? storedPath
            : storedPath.Replace('\\', '/');
}
