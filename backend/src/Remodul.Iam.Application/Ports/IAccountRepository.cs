using Remodul.Iam.Domain;

namespace Remodul.Iam.Application.Ports;

public interface IAccountRepository
{
    Task<Account?> GetByLogin(string login, CancellationToken cancellationToken);
    Task<Account?> GetById(Guid accountId, CancellationToken cancellationToken);
    Task<bool> AnyByLogin(string login, CancellationToken cancellationToken);
    Task<bool> AnyByRole(AccountRole role, CancellationToken cancellationToken);
    Task<IReadOnlyList<Account>> ListAll(CancellationToken cancellationToken);
    Task Add(Account account, CancellationToken cancellationToken);
    Task Update(Account account, CancellationToken cancellationToken);
}
