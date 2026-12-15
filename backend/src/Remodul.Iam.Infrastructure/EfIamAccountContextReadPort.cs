using Microsoft.EntityFrameworkCore;
using Remodul.Iam.Application.Ports;
using Remodul.Iam.Domain;

namespace Remodul.Iam.Infrastructure;

public sealed class EfIamAccountContextReadPort(DbContext dbContext) : IIamAccountContextReadPort
{
    private readonly DbContext _dbContext = dbContext;

    public async Task<IamAccountContextReadModel?> GetById(Guid accountId, CancellationToken cancellationToken)
    {
        var account = await _dbContext.Set<AccountEntity>()
            .AsNoTracking()
            .SingleOrDefaultAsync(x => x.Id == accountId, cancellationToken);
        if (account is null)
            return null;

        return new IamAccountContextReadModel(
            AccountId: account.Id,
            Role: account.Role.ToString(),
            AccountKind: MapAccountKind(account.AccountKind),
            IsActive: account.Status == AccountStatus.Active);
    }

    private static IamAccountKind MapAccountKind(AccountKind accountKind)
        => accountKind switch
        {
            AccountKind.Admin => IamAccountKind.Admin,
            AccountKind.TenantOwner => IamAccountKind.TenantOwner,
            AccountKind.OrdersActor => IamAccountKind.OrdersActor,
            _ => IamAccountKind.TenantOwner,
        };
}
