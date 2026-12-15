using Microsoft.AspNetCore.Mvc.Controllers;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.DependencyInjection;

namespace Remodul.Api.IntegrationTests;

public sealed class OrdersV2RoutingCutoverTests : IClassFixture<PostgresDatabaseFixture>
{
    private readonly PostgresDatabaseFixture _fixture;

    public OrdersV2RoutingCutoverTests(PostgresDatabaseFixture fixture)
    {
        _fixture = fixture;
    }

    [Fact]
    public void OrdersV2_endpoints_are_mapped_by_controllers()
    {
        using var scope = _fixture.Factory.Services.CreateScope();
        var endpointDataSource = scope.ServiceProvider.GetRequiredService<EndpointDataSource>();

        var ordersEndpoints = endpointDataSource.Endpoints
            .OfType<RouteEndpoint>()
            .Where(endpoint =>
            {
                var rawPattern = endpoint.RoutePattern.RawText ?? string.Empty;
                var normalized = rawPattern.TrimStart('/');
                return normalized.StartsWith("api/orders-v2", StringComparison.OrdinalIgnoreCase);
            })
            .ToList();

        Assert.NotEmpty(ordersEndpoints);
        Assert.All(ordersEndpoints, endpoint =>
        {
            Assert.Contains(endpoint.Metadata, metadata => metadata is ControllerActionDescriptor);
        });
    }
}
