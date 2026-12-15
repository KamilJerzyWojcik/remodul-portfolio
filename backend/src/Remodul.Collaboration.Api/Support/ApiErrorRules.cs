using Microsoft.AspNetCore.Http;

namespace Remodul.Collaboration.Api.Support;

internal static class ApiErrorRules
{
    internal static IResult ApiBadRequest(string code, IReadOnlyList<ApiFieldError>? fieldErrors = null, string? message = null)
        => Results.Json(
            new ApiErrorResponse(
                Code: code,
                Message: message ?? code,
                FieldErrors: fieldErrors ?? []),
            statusCode: StatusCodes.Status400BadRequest);

    internal static IResult ApiForbidden(string code = "NOT_AUTHORIZED", string? message = null)
        => Results.Json(
            new ApiErrorResponse(
                Code: code,
                Message: message ?? code,
                FieldErrors: []),
            statusCode: StatusCodes.Status403Forbidden);
}

internal sealed record ApiErrorResponse(string Code, string Message, IReadOnlyList<ApiFieldError> FieldErrors);
internal sealed record ApiFieldError(string Field, string Message);
