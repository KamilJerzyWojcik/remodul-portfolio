using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Remodul.Iam.Api.Contracts;
using Remodul.Iam.Api.Support;
using Remodul.Iam.Application.Contractor;
using Remodul.SharedKernel.Validation;

namespace Remodul.Iam.Api;

[ApiController]
[Authorize(Policy = "ContractorOnly")]
[Route("api/contractor/company-profile")]
public sealed class ContractorCompanyProfileController : ControllerBase
{
    private const int MaxLogoBytes = 1024 * 1024;

    [HttpGet]
    public async Task<IResult> Get(
        [FromServices] GetContractorCompanyProfile getCompanyProfile,
        CancellationToken ct)
    {
        if (!ApiCallerContext.IsTenantOwner(User))
            return ApiErrorRules.ApiForbidden();

        var accountId = ApiCallerContext.GetAccountId(User);
        var result = await getCompanyProfile.Handle(accountId, ct);
        return result switch
        {
            ContractorCompanyProfileResult.Success success => Results.Ok(success.Response),
            ContractorCompanyProfileResult.NotFound => Results.NotFound(new { code = "ACCOUNT_NOT_FOUND" }),
            _ => Results.Problem("Unsupported company profile result."),
        };
    }

    [HttpPut]
    public async Task<IResult> Update(
        UpdateContractorCompanyProfileRequest request,
        [FromServices] UpdateContractorCompanyProfile updateCompanyProfile,
        CancellationToken ct)
    {
        if (!ApiCallerContext.IsTenantOwner(User))
            return ApiErrorRules.ApiForbidden();

        var validationErrors = ValidateUpdateRequest(request);
        if (validationErrors.Count > 0)
            return ApiErrorRules.ApiBadRequest("INVALID_REQUEST", validationErrors);

        var accountId = ApiCallerContext.GetAccountId(User);
        var result = await updateCompanyProfile.Handle(
            new UpdateContractorCompanyProfileCommand(
                accountId,
                CommonInputValidation.Normalize(request.CompanyName)),
            ct);

        return result switch
        {
            ContractorCompanyProfileResult.Success success => Results.Ok(success.Response),
            ContractorCompanyProfileResult.NotFound => Results.NotFound(new { code = "ACCOUNT_NOT_FOUND" }),
            ContractorCompanyProfileResult.InvalidRequest => ApiErrorRules.ApiBadRequest("INVALID_REQUEST"),
            _ => Results.Problem("Unsupported company profile update result."),
        };
    }

    [HttpPost("logo")]
    [RequestFormLimits(MultipartBodyLengthLimit = MaxLogoBytes)]
    [RequestSizeLimit(MaxLogoBytes)]
    public async Task<IResult> UploadLogo(
        IFormFile? file,
        [FromServices] UploadContractorCompanyLogo uploadCompanyLogo,
        CancellationToken ct)
    {
        if (!ApiCallerContext.IsTenantOwner(User))
            return ApiErrorRules.ApiForbidden();

        var validationErrors = await ValidateLogoFile(file, ct);
        if (validationErrors.Count > 0)
            return ApiErrorRules.ApiBadRequest("INVALID_REQUEST", validationErrors);

        var accountId = ApiCallerContext.GetAccountId(User);
        await using var stream = file!.OpenReadStream();
        using var buffer = new MemoryStream();
        await stream.CopyToAsync(buffer, ct);

        var result = await uploadCompanyLogo.Handle(
            new UploadContractorCompanyLogoCommand(
                accountId,
                file.ContentType,
                buffer.ToArray(),
                DateTimeOffset.UtcNow),
            ct);

        return result switch
        {
            ContractorCompanyProfileResult.Success success => Results.Ok(success.Response),
            ContractorCompanyProfileResult.NotFound => Results.NotFound(new { code = "ACCOUNT_NOT_FOUND" }),
            ContractorCompanyProfileResult.InvalidRequest => ApiErrorRules.ApiBadRequest("INVALID_REQUEST"),
            _ => Results.Problem("Unsupported company logo upload result."),
        };
    }

    [HttpDelete("logo")]
    public async Task<IResult> RemoveLogo(
        [FromServices] RemoveContractorCompanyLogo removeCompanyLogo,
        CancellationToken ct)
    {
        if (!ApiCallerContext.IsTenantOwner(User))
            return ApiErrorRules.ApiForbidden();

        var accountId = ApiCallerContext.GetAccountId(User);
        var removed = await removeCompanyLogo.Handle(new RemoveContractorCompanyLogoCommand(accountId), ct);
        return removed
            ? Results.NoContent()
            : Results.NotFound(new { code = "ACCOUNT_NOT_FOUND" });
    }

    private static IReadOnlyList<ApiFieldError> ValidateUpdateRequest(UpdateContractorCompanyProfileRequest request)
    {
        var errors = new List<(string Field, string Message)>();
        CommonInputValidation.AddRequiredText(
            errors,
            "companyName",
            request.CompanyName,
            CommonInputValidation.CompanyNameMaxLength);
        return errors.Select(x => new ApiFieldError(x.Field, x.Message)).ToList();
    }

    private static async Task<IReadOnlyList<ApiFieldError>> ValidateLogoFile(IFormFile? file, CancellationToken ct)
    {
        var errors = new List<ApiFieldError>();
        if (file is null)
        {
            errors.Add(new ApiFieldError("file", "Required."));
            return errors;
        }

        if (file.Length <= 0)
            errors.Add(new ApiFieldError("file", "Required."));

        if (file.Length > MaxLogoBytes)
            errors.Add(new ApiFieldError("file", $"Maximum size is {MaxLogoBytes} bytes."));

        if (!IsAllowedContentType(file.ContentType))
            errors.Add(new ApiFieldError("file", "Unsupported image type."));

        if (errors.Count > 0)
            return errors;

        await using var stream = file.OpenReadStream();
        using var buffer = new MemoryStream();
        await stream.CopyToAsync(buffer, ct);
        if (!MatchesExpectedImageSignature(buffer.ToArray(), file.ContentType))
            errors.Add(new ApiFieldError("file", "Unsupported image payload."));

        return errors;
    }

    private static bool IsAllowedContentType(string? contentType)
        => string.Equals(contentType, "image/png", StringComparison.OrdinalIgnoreCase)
           || string.Equals(contentType, "image/jpeg", StringComparison.OrdinalIgnoreCase)
           || string.Equals(contentType, "image/webp", StringComparison.OrdinalIgnoreCase);

    private static bool MatchesExpectedImageSignature(byte[] bytes, string? contentType)
    {
        if (bytes.Length < 4 || string.IsNullOrWhiteSpace(contentType))
            return false;

        if (string.Equals(contentType, "image/png", StringComparison.OrdinalIgnoreCase))
            return bytes.Length >= 8
                   && bytes[0] == 0x89
                   && bytes[1] == 0x50
                   && bytes[2] == 0x4E
                   && bytes[3] == 0x47
                   && bytes[4] == 0x0D
                   && bytes[5] == 0x0A
                   && bytes[6] == 0x1A
                   && bytes[7] == 0x0A;

        if (string.Equals(contentType, "image/jpeg", StringComparison.OrdinalIgnoreCase))
            return bytes[0] == 0xFF && bytes[1] == 0xD8 && bytes[^2] == 0xFF && bytes[^1] == 0xD9;

        if (string.Equals(contentType, "image/webp", StringComparison.OrdinalIgnoreCase))
            return bytes.Length >= 12
                   && bytes[0] == 0x52
                   && bytes[1] == 0x49
                   && bytes[2] == 0x46
                   && bytes[3] == 0x46
                   && bytes[8] == 0x57
                   && bytes[9] == 0x45
                   && bytes[10] == 0x42
                   && bytes[11] == 0x50;

        return false;
    }
}
