namespace Remodul.Iam.Application.Ports;

public interface IIamAccountReadPort
{
    Task<IReadOnlyDictionary<Guid, string>> GetCompanyNamesByIds(
        IReadOnlyCollection<Guid> accountIds,
        CancellationToken cancellationToken);
}
