namespace Remodul.Orders.Api;

internal static class OrdersValidationProblemFactory
{
    internal static IResult PermissionDenied()
        => Results.Json(
            new
            {
                code = "PERMISSION_DENIED",
                fieldErrors = Array.Empty<object>(),
            },
            statusCode: StatusCodes.Status403Forbidden);

    internal static IResult TransitionNotAllowed()
        => Results.Json(
            new
            {
                code = "VALIDATION_TRANSITION_NOT_ALLOWED",
                fieldErrors = Array.Empty<object>(),
            },
            statusCode: StatusCodes.Status400BadRequest);

    internal static IResult? ValidationRequired(IReadOnlyCollection<(string Field, string Message)> errors)
    {
        if (errors.Count == 0)
            return null;

        return Results.Json(
            new
            {
                code = "VALIDATION_REQUIRED_FIELD",
                fieldErrors = errors.Select(error => new { field = error.Field, message = error.Message }).ToArray(),
            },
            statusCode: StatusCodes.Status400BadRequest);
    }

    internal static IResult PayloadTooLarge(IReadOnlyCollection<(string Field, string Message)> errors)
        => Results.Json(
            new
            {
                code = "PAYLOAD_TOO_LARGE",
                fieldErrors = errors.Select(error => new { field = error.Field, message = error.Message }).ToArray(),
            },
            statusCode: StatusCodes.Status413PayloadTooLarge);

    internal static IResult PayloadTooLarge(string field, string message)
        => PayloadTooLarge([(field, message)]);
}
