using Microsoft.AspNetCore.Http;

namespace Remodul.Iam.Api.Support;

internal static class ApiErrorRules
{
    internal static IResult ApiBadRequest(string code, IReadOnlyList<ApiFieldError>? fieldErrors = null, string? message = null)
        => Results.Json(
            new ApiErrorResponse(
                Code: code,
                Message: message ?? code,
                FieldErrors: fieldErrors ?? []),
            statusCode: StatusCodes.Status400BadRequest);

    internal static IResult ApiUnauthorized(string code, string? message = null)
        => ApiError(StatusCodes.Status401Unauthorized, code, message: message);

    internal static IResult ApiForbidden(string code = "NOT_AUTHORIZED", string? message = null)
        => ApiError(StatusCodes.Status403Forbidden, code, message: message);

    internal static IResult ApiError(int statusCode, string code, IReadOnlyList<ApiFieldError>? fieldErrors = null, string? message = null)
        => Results.Json(
            new ApiErrorResponse(
                Code: code,
                Message: message ?? code,
                FieldErrors: fieldErrors ?? []),
            statusCode: statusCode);
}

internal sealed record ApiErrorResponse(string Code, string Message, IReadOnlyList<ApiFieldError> FieldErrors);
internal sealed record ApiFieldError(string Field, string Message);
