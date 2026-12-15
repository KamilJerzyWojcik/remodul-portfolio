using Remodul.Orders.Application.UseCases.OrdersCore;

public static class OrdersUseCaseResultMapper
{
    public static IResult ToHttpResult(OrdersUseCaseResult result)
    {
        var output = result switch
        {
            OrdersUseCaseResult.Success success => success.Output,
            OrdersUseCaseResult.Validation validation => validation.Output,
            OrdersUseCaseResult.PayloadTooLarge payloadTooLarge => payloadTooLarge.Output,
            OrdersUseCaseResult.Forbidden forbidden => forbidden.Output,
            OrdersUseCaseResult.TenantScopeViolation tenantScopeViolation => tenantScopeViolation.Output,
            OrdersUseCaseResult.NotFound notFound => notFound.Output,
            OrdersUseCaseResult.Conflict conflict => conflict.Output,
            OrdersUseCaseResult.Unknown unknown => unknown.Output,
            _ => null,
        };

        if (output is IResult httpResult)
            return httpResult;

        return result switch
        {
            OrdersUseCaseResult.Success => Results.Ok(output),
            OrdersUseCaseResult.Validation => Results.BadRequest(output),
            OrdersUseCaseResult.PayloadTooLarge => Results.Json(output, statusCode: StatusCodes.Status413PayloadTooLarge),
            OrdersUseCaseResult.Forbidden => output is null
                ? Results.Forbid()
                : Results.Json(output, statusCode: StatusCodes.Status403Forbidden),
            OrdersUseCaseResult.TenantScopeViolation => Results.Json(
                output ?? new { code = "TENANT_SCOPE_VIOLATION" },
                statusCode: StatusCodes.Status403Forbidden),
            OrdersUseCaseResult.NotFound => Results.NotFound(output),
            OrdersUseCaseResult.Conflict => Results.Conflict(output),
            OrdersUseCaseResult.Unknown => Results.Problem("Unhandled orders use-case output."),
            _ => Results.Problem("Unsupported orders use-case result."),
        };
    }
}
