using Microsoft.EntityFrameworkCore;
using Remodul.Iam.Application.Ports;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class OrdersWorkerAccountSyncService(
    DbContext db,
    IOrdersAccountProvisioningPort accountProvisioningPort,
    IIamOrdersAccountManagementPort iamOrdersAccountManagementPort)
{
    private const string WorkerOrdersRole = "Pracownik";

    private readonly DbContext _db = db;
    private readonly IOrdersAccountProvisioningPort _accountProvisioningPort = accountProvisioningPort;
    private readonly IIamOrdersAccountManagementPort _iamOrdersAccountManagementPort = iamOrdersAccountManagementPort;

    public async Task<ProvisionOrdersAccountResult> ProvisionWorkerAccount(
        string firstName,
        string lastName,
        string phone,
        string normalizedEmail,
        string generatedPassword,
        Guid tenantAccountId,
        CancellationToken ct)
    {
        var provisionResult = await _accountProvisioningPort.Provision(
            new ProvisionOrdersAccountCommand(
                Role: OrdersProvisioningAccountRole.Contractor,
                CompanyName: BuildDisplayName(firstName, lastName),
                Login: normalizedEmail,
                Password: generatedPassword),
            ct);

        if (provisionResult is not ProvisionOrdersAccountResult.Success success)
            return provisionResult;

        _db.Set<OrderV2ActorProfileEntity>().Add(new OrderV2ActorProfileEntity
        {
            AccountId = success.Account.AccountId,
            OrdersRole = WorkerOrdersRole,
            TenantAccountId = tenantAccountId,
            FirstName = firstName.Trim(),
            LastName = lastName.Trim(),
            Phone = phone.Trim(),
            Email = normalizedEmail,
            IsActive = true,
            CreatedAt = DateTimeOffset.UtcNow,
        });

        return provisionResult;
    }

    public async Task<WorkerAccountLink?> ResolveWorkerAccount(OrderV2WorkerEntity worker, Guid tenantAccountId, CancellationToken ct)
    {
        var account = await _iamOrdersAccountManagementPort.GetByLogin(worker.Email, ct);
        if (account is null)
            return null;

        var profile = await _db.Set<OrderV2ActorProfileEntity>().SingleOrDefaultAsync(
            x => x.AccountId == account.AccountId
                 && x.OrdersRole == WorkerOrdersRole
                 && x.TenantAccountId == tenantAccountId,
            ct);
        if (profile is null)
            return null;

        return new WorkerAccountLink(account, profile);
    }

    public Task<bool> LoginExists(string normalizedEmail, Guid excludedAccountId, CancellationToken ct)
        => _iamOrdersAccountManagementPort.ExistsByLogin(normalizedEmail, excludedAccountId, ct);

    public async Task<bool> UpdateWorkerAccount(
        WorkerAccountLink link,
        string firstName,
        string lastName,
        string phone,
        string normalizedEmail,
        CancellationToken ct)
    {
        var updated = await _iamOrdersAccountManagementPort.UpdateAccount(
            link.Account.AccountId,
            BuildDisplayName(firstName, lastName),
            normalizedEmail,
            passwordHash: null,
            ct);
        if (!updated)
            return false;

        link.Profile.FirstName = firstName.Trim();
        link.Profile.LastName = lastName.Trim();
        link.Profile.Phone = phone.Trim();
        link.Profile.Email = normalizedEmail;
        return true;
    }

    public Task<bool> SetPasswordHash(WorkerAccountLink link, string passwordHash, CancellationToken ct)
        => _iamOrdersAccountManagementPort.SetPasswordHash(link.Account.AccountId, passwordHash, ct);

    public async Task<bool> DeactivateWorkerAccount(WorkerAccountLink link, CancellationToken ct)
    {
        var deactivated = await _iamOrdersAccountManagementPort.Deactivate(link.Account.AccountId, ct);
        if (!deactivated)
            return false;

        link.Profile.IsActive = false;
        return true;
    }

    private static string BuildDisplayName(string firstName, string lastName)
        => $"{firstName.Trim()} {lastName.Trim()}";
}

public sealed record WorkerAccountLink(
    IamOrdersAccountModel Account,
    OrderV2ActorProfileEntity Profile);
