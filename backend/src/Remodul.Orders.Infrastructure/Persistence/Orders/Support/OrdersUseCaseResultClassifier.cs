using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.AspNetCore.Http;
using Remodul.Orders.Application.UseCases.OrdersCore;

internal static class OrdersUseCaseResultClassifier
{
    public static async Task<OrdersUseCaseResult> Classify(IResult result, CancellationToken ct)
    {
        var (statusCode, _, body) = await InspectResult(result, ct);

        return statusCode switch
        {
            StatusCodes.Status200OK or StatusCodes.Status201Created => new OrdersUseCaseResult.Success(result),
            StatusCodes.Status400BadRequest => new OrdersUseCaseResult.Validation(result),
            StatusCodes.Status403Forbidden => IsTenantScopeViolation(body)
                ? new OrdersUseCaseResult.TenantScopeViolation(result)
                : new OrdersUseCaseResult.Forbidden(result),
            StatusCodes.Status404NotFound => new OrdersUseCaseResult.NotFound(result),
            StatusCodes.Status409Conflict => new OrdersUseCaseResult.Conflict(result),
            _ => new OrdersUseCaseResult.Unknown(result),
        };
    }

    private static bool IsTenantScopeViolation(string? body)
    {
        if (string.IsNullOrWhiteSpace(body))
            return false;

        try
        {
            var code = JsonNode.Parse(body)?["code"]?.GetValue<string>();
            return string.Equals(code, "TENANT_SCOPE_VIOLATION", StringComparison.OrdinalIgnoreCase);
        }
        catch
        {
            return false;
        }
    }

    private static Task<(int StatusCode, string? ContentType, string? Body)> InspectResult(IResult result, CancellationToken ct)
    {
        _ = ct;

        var statusCode = result is IStatusCodeHttpResult statusCodeResult
            ? statusCodeResult.StatusCode ?? StatusCodes.Status200OK
            : StatusCodes.Status200OK;

        var contentType = result is IContentTypeHttpResult contentTypeResult
            ? contentTypeResult.ContentType
            : null;

        string? body = null;
        if (result is IValueHttpResult valueResult && valueResult.Value is not null)
        {
            body = valueResult.Value is string text
                ? text
                : JsonSerializer.Serialize(valueResult.Value);
        }

        return Task.FromResult((statusCode, contentType, body));
    }
}
