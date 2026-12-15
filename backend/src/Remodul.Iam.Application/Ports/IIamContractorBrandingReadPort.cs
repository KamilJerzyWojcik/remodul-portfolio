namespace Remodul.Iam.Application.Ports;

public sealed record IamContractorBrandingModel(
    Guid AccountId,
    string CompanyName,
    string? LogoDataUrl);

public interface IIamContractorBrandingReadPort
{
    Task<IamContractorBrandingModel?> GetByAccountId(Guid accountId, CancellationToken cancellationToken);
}
