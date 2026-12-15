using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;

namespace Remodul.Orders.Application.UseCases.ForemanWorkflow;

internal static class ForemanMediaUseCaseResults
{
    public static OrdersUseCaseResult TransitionNotAllowed()
        => Conflict("VALIDATION_TRANSITION_NOT_ALLOWED");

    public static OrdersUseCaseResult Conflict(string code)
        => new OrdersUseCaseResult.Conflict(ErrorPayload(code));

    public static OrdersUseCaseResult ValidationRequired(string fieldName)
        => Validation(fieldName, "Required.");

    public static OrdersUseCaseResult Validation(string field, string message)
        => new OrdersUseCaseResult.Validation(new
        {
            code = "VALIDATION_REQUIRED_FIELD",
            fieldErrors = new[] { new { field, message } },
        });

    public static OrdersUseCaseResult PayloadTooLarge()
        => new OrdersUseCaseResult.PayloadTooLarge(new
        {
            code = "PAYLOAD_TOO_LARGE",
            fieldErrors = new[] { new { field = "content", message = $"Binary content must not exceed {ForemanMediaLimits.MaxBytes} bytes." } },
        });

    public static OrdersUseCaseResult PermissionDenied(OrdersActorContext actor, string resource, string action)
        => new OrdersUseCaseResult.Forbidden(AccessErrorPayload("PERMISSION_DENIED", actor, resource, action));

    public static OrdersUseCaseResult TenantScopeViolation(OrdersActorContext actor, string resource, string action)
        => new OrdersUseCaseResult.TenantScopeViolation(AccessErrorPayload("TENANT_SCOPE_VIOLATION", actor, resource, action));

    public static OrdersUseCaseResult NotFound(string code)
        => new OrdersUseCaseResult.NotFound(ErrorPayload(code));

    public static OrdersUseCaseResult SuccessMedia(string mediaId)
        => new OrdersUseCaseResult.Success(new { mediaId });

    private static object ErrorPayload(string code)
        => new { code, fieldErrors = Array.Empty<object>() };

    private static object AccessErrorPayload(string code, OrdersActorContext actor, string resource, string action)
        => new
        {
            code,
            fieldErrors = new[]
            {
                new { field = "resource", message = resource },
                new { field = "action", message = action },
                new { field = "role", message = actor.RoleWire },
            },
        };
}
