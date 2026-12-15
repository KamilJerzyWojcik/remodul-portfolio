using System.Text.Json;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.DependencyInjection;

namespace Remodul.Api.UnitTests;

public sealed class ApiErrorRulesTests
{
    [Fact]
    public async Task Api_bad_request_returns_expected_error_shape()
    {
        var result = ApiErrorRules.ApiBadRequest(
            "INVALID_DATE",
            [new ApiFieldError("date", "Expected format: yyyy-MM-dd.")]);

        var (statusCode, payload) = await Execute(result);

        Assert.Equal(StatusCodes.Status400BadRequest, statusCode);
        Assert.Equal("INVALID_DATE", payload.Code);
        Assert.Equal("INVALID_DATE", payload.Message);
        Assert.Single(payload.FieldErrors);
        Assert.Equal("date", payload.FieldErrors[0].Field);
    }

    [Fact]
    public async Task Api_error_preserves_custom_message_and_status()
    {
        var result = ApiErrorRules.ApiError(
            StatusCodes.Status409Conflict,
            "CONTRACT_ALREADY_EXISTS",
            message: "Contract already exists.");

        var (statusCode, payload) = await Execute(result);

        Assert.Equal(StatusCodes.Status409Conflict, statusCode);
        Assert.Equal("CONTRACT_ALREADY_EXISTS", payload.Code);
        Assert.Equal("Contract already exists.", payload.Message);
        Assert.Empty(payload.FieldErrors);
    }

    [Fact]
    public void Normalize_api_error_body_rejects_non_error_status()
    {
        var normalized = ApiErrorRules.TryNormalizeApiErrorBody(StatusCodes.Status200OK, """{"code":"X"}""", out _);

        Assert.False(normalized);
    }

    [Fact]
    public void Normalize_api_error_body_rejects_invalid_json()
    {
        var normalized = ApiErrorRules.TryNormalizeApiErrorBody(StatusCodes.Status400BadRequest, "not-json", out _);

        Assert.False(normalized);
    }

    [Fact]
    public void Normalize_api_error_body_rejects_missing_code()
    {
        var normalized = ApiErrorRules.TryNormalizeApiErrorBody(
            StatusCodes.Status400BadRequest,
            """{"message":"INVALID"}""",
            out _);

        Assert.False(normalized);
    }

    [Fact]
    public void Normalize_api_error_body_fills_missing_message_and_field_errors()
    {
        var normalized = ApiErrorRules.TryNormalizeApiErrorBody(
            StatusCodes.Status400BadRequest,
            """{"code":"INVALID_DATE"}""",
            out var body);

        Assert.True(normalized);

        var payload = JsonSerializer.Deserialize<ApiErrorResponse>(body, new JsonSerializerOptions(JsonSerializerDefaults.Web));
        Assert.NotNull(payload);
        Assert.Equal("INVALID_DATE", payload.Code);
        Assert.Equal("INVALID_DATE", payload.Message);
        Assert.NotNull(payload.FieldErrors);
        Assert.Empty(payload.FieldErrors);
    }

    [Fact]
    public void Normalize_api_error_body_keeps_existing_message_and_field_errors()
    {
        var normalized = ApiErrorRules.TryNormalizeApiErrorBody(
            StatusCodes.Status403Forbidden,
            """{"code":"NOT_AUTHORIZED","message":"blocked","fieldErrors":[{"field":"x","message":"y"}]}""",
            out var body);

        Assert.True(normalized);

        var payload = JsonSerializer.Deserialize<ApiErrorResponse>(body, new JsonSerializerOptions(JsonSerializerDefaults.Web));
        Assert.NotNull(payload);
        Assert.Equal("NOT_AUTHORIZED", payload.Code);
        Assert.Equal("blocked", payload.Message);
        Assert.Single(payload.FieldErrors);
        Assert.Equal("x", payload.FieldErrors[0].Field);
    }

    private static async Task<(int StatusCode, ApiErrorResponse Payload)> Execute(IResult result)
    {
        var context = new DefaultHttpContext();
        var services = new ServiceCollection();
        services.AddOptions();
        services.AddLogging();
        context.RequestServices = services.BuildServiceProvider();
        var stream = new MemoryStream();
        context.Response.Body = stream;

        await result.ExecuteAsync(context);

        stream.Position = 0;
        var body = await new StreamReader(stream).ReadToEndAsync();
        var payload = JsonSerializer.Deserialize<ApiErrorResponse>(body, new JsonSerializerOptions(JsonSerializerDefaults.Web));

        Assert.NotNull(payload);
        return (context.Response.StatusCode, payload);
    }
}
