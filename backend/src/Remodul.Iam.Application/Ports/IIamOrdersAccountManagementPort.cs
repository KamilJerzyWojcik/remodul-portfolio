namespace Remodul.Iam.Application.Ports;

public sealed record IamOrdersAccountModel(
    Guid AccountId,
    string CompanyName,
    string Login,
    string Role,
    bool IsActive);

public interface IIamOrdersAccountManagementPort
{
    Task<IamOrdersAccountModel?> GetById(Guid accountId, CancellationToken cancellationToken);

    Task<IamOrdersAccountModel?> GetByLogin(string normalizedLogin, CancellationToken cancellationToken);

    Task<IReadOnlyDictionary<Guid, IamOrdersAccountModel>> GetByIds(
        IReadOnlyCollection<Guid> accountIds,
        CancellationToken cancellationToken);

    Task<bool> ExistsByLogin(
        string normalizedLogin,
        Guid? excludedAccountId,
        CancellationToken cancellationToken);

    Task<bool> UpdateAccount(
        Guid accountId,
        string companyName,
        string login,
        string? passwordHash,
        CancellationToken cancellationToken);

    Task<bool> SetPasswordHash(
        Guid accountId,
        string passwordHash,
        CancellationToken cancellationToken);

    Task<bool> Deactivate(
        Guid accountId,
        CancellationToken cancellationToken);
}
