using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.DependencyInjection;
using Remodul.Orders.Application.UseCases.OrdersCore;

namespace Remodul.Api.UnitTests;

public sealed class OrdersUseCaseResultMapperTests
{
    [Fact]
    public async Task Forbidden_with_payload_returns_403_json_body()
    {
        var result = OrdersUseCaseResultMapper.ToHttpResult(
            new OrdersUseCaseResult.Forbidden(new { code = "PERMISSION_DENIED" }));

        var (statusCode, body) = await Execute(result);

        Assert.Equal(StatusCodes.Status403Forbidden, statusCode);
        Assert.Contains("\"code\":\"PERMISSION_DENIED\"", body, StringComparison.Ordinal);
    }

    [Fact]
    public async Task Tenant_scope_violation_with_payload_returns_403_json_body()
    {
        var result = OrdersUseCaseResultMapper.ToHttpResult(
            new OrdersUseCaseResult.TenantScopeViolation(new { code = "TENANT_SCOPE_VIOLATION", detail = "tenant" }));

        var (statusCode, body) = await Execute(result);

        Assert.Equal(StatusCodes.Status403Forbidden, statusCode);
        Assert.Contains("\"code\":\"TENANT_SCOPE_VIOLATION\"", body, StringComparison.Ordinal);
        Assert.Contains("\"detail\":\"tenant\"", body, StringComparison.Ordinal);
    }

    private static async Task<(int? StatusCode, string Body)> Execute(IResult result)
    {
        var httpContext = new DefaultHttpContext();
        httpContext.RequestServices = new ServiceCollection()
            .AddLogging()
            .AddOptions()
            .BuildServiceProvider();
        await using var body = new MemoryStream();
        httpContext.Response.Body = body;

        await result.ExecuteAsync(httpContext);

        body.Position = 0;
        using var reader = new StreamReader(body);
        return (httpContext.Response.StatusCode, await reader.ReadToEndAsync());
    }
}
