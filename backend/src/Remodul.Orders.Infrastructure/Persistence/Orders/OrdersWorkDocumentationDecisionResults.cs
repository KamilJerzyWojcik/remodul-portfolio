using Microsoft.AspNetCore.Http;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Application.UseCases.WorkDocumentation;

namespace Remodul.Orders.Infrastructure.Persistence;

internal static class OrdersWorkDocumentationDecisionResults
{
    private static readonly HashSet<string> ValidationCodes = new(StringComparer.Ordinal)
    {
        "VALIDATION_REQUIRED_FIELD",
        "VALIDATION_FILE_COUNT",
        "VALIDATION_FILE_TOO_LARGE",
        "VALIDATION_FILE_FORMAT",
    };

    internal static OrdersUseCaseResult? ToFailure(
        WorkDocumentationDecision decision,
        OrdersActorContext actor,
        string resource,
        string action)
    {
        if (decision.Allowed)
            return null;

        if (string.Equals(decision.Code, "PERMISSION_DENIED", StringComparison.Ordinal))
        {
            return new OrdersUseCaseResult.Forbidden(
                Results.Json(
                    new
                    {
                        code = "PERMISSION_DENIED",
                        fieldErrors = new[]
                        {
                            new { field = "resource", message = resource },
                            new { field = "action", message = action },
                            new { field = "role", message = actor.RoleWire },
                        },
                    },
                    statusCode: StatusCodes.Status403Forbidden));
        }

        var fieldErrors = string.IsNullOrWhiteSpace(decision.Field)
            ? Array.Empty<object>()
            : [new { field = decision.Field, message = decision.Message ?? string.Empty }];
        var payload = new { code = decision.Code, fieldErrors };

        return ValidationCodes.Contains(decision.Code ?? string.Empty)
            ? new OrdersUseCaseResult.Validation(Results.Json(payload, statusCode: StatusCodes.Status400BadRequest))
            : new OrdersUseCaseResult.Conflict(Results.Json(payload, statusCode: StatusCodes.Status409Conflict));
    }
}
