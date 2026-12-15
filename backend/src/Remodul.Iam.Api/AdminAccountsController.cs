using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Remodul.Iam.Api.Contracts;
using Remodul.Iam.Api.Support;
using Remodul.Iam.Application.Admin;
using Remodul.Iam.Domain;
using Remodul.SharedKernel.Validation;

namespace Remodul.Iam.Api;

[ApiController]
[Authorize(Policy = "AdminOnly")]
[Route("api/admin/accounts")]
public sealed class AdminAccountsController : ControllerBase
{
    [HttpPost]
    public async Task<IResult> CreateAccount(
        CreateAccountRequest request,
        [FromServices] CreateAccount createAccount,
        CancellationToken ct)
    {
        var validationErrors = ValidateCreateAccountRequest(request);
        if (validationErrors.Count > 0)
            return ApiErrorRules.ApiBadRequest("VALIDATION_REQUIRED_FIELD", validationErrors);

        if (!Enum.TryParse<AccountRole>(request.Role, ignoreCase: true, out var role))
            return Results.BadRequest(new { code = "INVALID_ROLE" });

        var result = await createAccount.Handle(new CreateAccountCommand(
            role,
            CommonInputValidation.Normalize(request.CompanyName),
            CommonInputValidation.Normalize(request.Login).ToLowerInvariant()), ct);

        return result switch
        {
            CreateAccountResult.Success success => Results.Ok(new
            {
                accountId = success.Response.AccountId,
                generatedPassword = success.Response.GeneratedPassword,
            }),
            CreateAccountResult.LoginAlreadyExists => Results.Json(new { code = "LOGIN_ALREADY_EXISTS" }, statusCode: StatusCodes.Status409Conflict),
            CreateAccountResult.UnsupportedRole => Results.BadRequest(new { code = "UNSUPPORTED_ROLE" }),
            CreateAccountResult.InvalidRequest => Results.BadRequest(new { code = "INVALID_REQUEST" }),
            _ => Results.Problem("Unsupported create account result."),
        };
    }

    [HttpPost("{accountId:guid}/reset-password")]
    public async Task<IResult> ResetPassword(
        Guid accountId,
        [FromServices] ResetPassword resetPassword,
        CancellationToken ct)
    {
        var result = await resetPassword.Handle(new ResetPasswordCommand(accountId), ct);

        return result switch
        {
            ResetPasswordResult.Success success => Results.Ok(new { generatedPassword = success.Response.GeneratedPassword }),
            ResetPasswordResult.AccountNotFound => Results.NotFound(new { code = "ACCOUNT_NOT_FOUND" }),
            ResetPasswordResult.CannotResetAdmin => Results.BadRequest(new { code = "CANNOT_RESET_ADMIN" }),
            _ => Results.Problem("Unsupported reset password result."),
        };
    }

    [HttpPost("{accountId:guid}/deactivate")]
    public async Task<IResult> DeactivateAccount(
        Guid accountId,
        [FromServices] DeactivateAccount deactivateAccount,
        CancellationToken ct)
    {
        var result = await deactivateAccount.Handle(new DeactivateAccountCommand(accountId), ct);

        return result switch
        {
            DeactivateAccountResult.Success => Results.NoContent(),
            DeactivateAccountResult.AccountNotFound => Results.NotFound(new { code = "ACCOUNT_NOT_FOUND" }),
            DeactivateAccountResult.CannotDeactivateAdmin => Results.BadRequest(new { code = "CANNOT_DEACTIVATE_ADMIN" }),
            _ => Results.Problem("Unsupported deactivate account result."),
        };
    }

    [HttpGet]
    public async Task<IResult> ListAccounts(
        [FromServices] ListAccounts listAccounts,
        CancellationToken ct)
    {
        var result = await listAccounts.Handle(ct);

        return Results.Ok(result.Select(x => new
        {
            accountId = x.AccountId,
            companyName = x.CompanyName,
            login = x.Login,
            role = x.Role.ToString(),
            status = x.Status.ToString(),
        }));
    }

    private static List<ApiFieldError> ValidateCreateAccountRequest(CreateAccountRequest request)
    {
        var errors = new List<(string Field, string Message)>();
        CommonInputValidation.AddRequiredText(errors, "companyName", request.CompanyName, CommonInputValidation.CompanyNameMaxLength);
        CommonInputValidation.AddLogin(errors, "login", request.Login);
        return errors.Select(x => new ApiFieldError(x.Field, x.Message)).ToList();
    }
}
