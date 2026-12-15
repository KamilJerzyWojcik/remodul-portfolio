namespace Remodul.Api.UnitTests;

public sealed class OrdersRealtimeArchitectureTests
{
    [Fact]
    public void Orders_realtime_transport_lives_in_orders_api_not_root_host()
    {
        var repoRoot = FindRepositoryRoot();
        var hostRoot = Path.Combine(repoRoot, "backend", "src", "Remodul.Api");
        var ordersApiRoot = Path.Combine(repoRoot, "backend", "src", "Remodul.Orders.Api");

        Assert.False(File.Exists(Path.Combine(hostRoot, "OrdersRealtimeHub.cs")));
        Assert.False(File.Exists(Path.Combine(hostRoot, "SignalROrdersRealtimePublisher.cs")));
        Assert.True(File.Exists(Path.Combine(ordersApiRoot, "Realtime", "OrdersRealtimeHub.cs")));
        Assert.True(File.Exists(Path.Combine(ordersApiRoot, "Realtime", "SignalROrdersRealtimePublisher.cs")));
    }

    private static string FindRepositoryRoot()
    {
        var directory = new DirectoryInfo(AppContext.BaseDirectory);
        while (directory is not null)
        {
            var backendSrc = Path.Combine(directory.FullName, "backend", "src");
            if (Directory.Exists(backendSrc))
                return directory.FullName;

            directory = directory.Parent;
        }

        throw new InvalidOperationException("Repository root not found.");
    }
}
