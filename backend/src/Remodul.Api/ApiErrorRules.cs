using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.AspNetCore.Http;

internal static class ApiErrorRules
{
    internal static IResult ApiBadRequest(string code, IReadOnlyList<ApiFieldError>? fieldErrors = null, string? message = null)
        => ApiError(StatusCodes.Status400BadRequest, code, fieldErrors, message);

    internal static IResult ApiError(int statusCode, string code, IReadOnlyList<ApiFieldError>? fieldErrors = null, string? message = null)
        => Results.Json(
            new ApiErrorResponse(
                Code: code,
                Message: message ?? code,
                FieldErrors: fieldErrors ?? []),
            statusCode: statusCode);

    internal static bool TryNormalizeApiErrorBody(int statusCode, string body, out string normalized)
    {
        normalized = string.Empty;

        if (statusCode < 400 || string.IsNullOrWhiteSpace(body))
            return false;

        JsonNode? node;
        try
        {
            node = JsonNode.Parse(body);
        }
        catch
        {
            return false;
        }

        if (node is not JsonObject json)
            return false;

        if (!json.TryGetPropertyValue("code", out var codeNode))
            return false;

        var code = codeNode?.GetValue<string>();
        if (string.IsNullOrWhiteSpace(code))
            return false;

        if (!json.ContainsKey("message"))
            json["message"] = code;

        if (!json.ContainsKey("fieldErrors"))
            json["fieldErrors"] = new JsonArray();

        normalized = json.ToJsonString(new JsonSerializerOptions(JsonSerializerDefaults.Web));
        return true;
    }
}
