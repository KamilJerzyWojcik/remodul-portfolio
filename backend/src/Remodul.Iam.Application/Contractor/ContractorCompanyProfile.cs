using Remodul.Iam.Application.Ports;

namespace Remodul.Iam.Application.Contractor;

public sealed record ContractorCompanyProfileResponse(
    string CompanyName,
    bool HasLogo,
    string? LogoDataUrl,
    string? LogoUpdatedAtUtc);

public sealed record UpdateContractorCompanyProfileCommand(Guid AccountId, string CompanyName);
public sealed record UploadContractorCompanyLogoCommand(Guid AccountId, string ContentType, byte[] Content, DateTimeOffset UploadedAtUtc);
public sealed record RemoveContractorCompanyLogoCommand(Guid AccountId);

public abstract record ContractorCompanyProfileResult
{
    private ContractorCompanyProfileResult() { }

    public sealed record Success(ContractorCompanyProfileResponse Response) : ContractorCompanyProfileResult;
    public sealed record NotFound : ContractorCompanyProfileResult;
    public sealed record InvalidRequest : ContractorCompanyProfileResult;
}

public sealed class GetContractorCompanyProfile(IContractorCompanyProfileRepository repository)
{
    private readonly IContractorCompanyProfileRepository _repository = repository;

    public async Task<ContractorCompanyProfileResult> Handle(Guid accountId, CancellationToken cancellationToken)
    {
        var profile = await _repository.Get(accountId, cancellationToken);
        return profile is null
            ? new ContractorCompanyProfileResult.NotFound()
            : new ContractorCompanyProfileResult.Success(ToResponse(profile));
    }

    internal static ContractorCompanyProfileResponse ToResponse(ContractorCompanyProfileSnapshot profile)
    {
        var hasLogo = profile.LogoContent is { Length: > 0 } && !string.IsNullOrWhiteSpace(profile.LogoContentType);
        var logoDataUrl = hasLogo
            ? $"data:{profile.LogoContentType};base64,{Convert.ToBase64String(profile.LogoContent!)}"
            : null;

        return new ContractorCompanyProfileResponse(
            CompanyName: profile.CompanyName,
            HasLogo: hasLogo,
            LogoDataUrl: logoDataUrl,
            LogoUpdatedAtUtc: profile.LogoUpdatedAtUtc?.ToString("O"));
    }
}

public sealed class UpdateContractorCompanyProfile(IContractorCompanyProfileRepository repository)
{
    private readonly IContractorCompanyProfileRepository _repository = repository;

    public async Task<ContractorCompanyProfileResult> Handle(UpdateContractorCompanyProfileCommand command, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(command.CompanyName))
            return new ContractorCompanyProfileResult.InvalidRequest();

        var updated = await _repository.UpdateCompanyName(command.AccountId, command.CompanyName, cancellationToken);
        if (!updated)
            return new ContractorCompanyProfileResult.NotFound();

        var profile = await _repository.Get(command.AccountId, cancellationToken);
        return profile is null
            ? new ContractorCompanyProfileResult.NotFound()
            : new ContractorCompanyProfileResult.Success(GetContractorCompanyProfile.ToResponse(profile));
    }
}

public sealed class UploadContractorCompanyLogo(IContractorCompanyProfileRepository repository)
{
    private readonly IContractorCompanyProfileRepository _repository = repository;

    public async Task<ContractorCompanyProfileResult> Handle(UploadContractorCompanyLogoCommand command, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(command.ContentType) || command.Content.Length == 0)
            return new ContractorCompanyProfileResult.InvalidRequest();

        var saved = await _repository.SaveLogo(
            command.AccountId,
            command.ContentType,
            command.Content,
            command.UploadedAtUtc,
            cancellationToken);
        if (!saved)
            return new ContractorCompanyProfileResult.NotFound();

        var profile = await _repository.Get(command.AccountId, cancellationToken);
        return profile is null
            ? new ContractorCompanyProfileResult.NotFound()
            : new ContractorCompanyProfileResult.Success(GetContractorCompanyProfile.ToResponse(profile));
    }
}

public sealed class RemoveContractorCompanyLogo(IContractorCompanyProfileRepository repository)
{
    private readonly IContractorCompanyProfileRepository _repository = repository;

    public async Task<bool> Handle(RemoveContractorCompanyLogoCommand command, CancellationToken cancellationToken)
        => await _repository.RemoveLogo(command.AccountId, cancellationToken);
}
