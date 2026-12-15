using Microsoft.EntityFrameworkCore;
using Remodul.Iam.Application.Ports;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class OrderStateContactProjectionBuilder(
    DbContext db,
    IIamOrdersAccountManagementPort iamOrdersAccountManagementPort)
{
    private readonly DbContext _db = db;
    private readonly IIamOrdersAccountManagementPort _iamOrdersAccountManagementPort = iamOrdersAccountManagementPort;

    public async Task<OrderStateCompanyNames> LoadCompanyNames(OrderV2OrderEntity order, CancellationToken ct)
    {
        var companyAccounts = await _iamOrdersAccountManagementPort.GetByIds(
            [order.ClientAccountId, order.ContractorAccountId],
            ct);
        var clientCompanyName = companyAccounts.TryGetValue(order.ClientAccountId, out var clientAccount)
            ? clientAccount.CompanyName
            : string.Empty;
        var contractorCompanyName = companyAccounts.TryGetValue(order.ContractorAccountId, out var contractorAccount)
            ? contractorAccount.CompanyName
            : string.Empty;

        return new OrderStateCompanyNames(clientCompanyName, contractorCompanyName);
    }

    public async Task<OrderPartnerContactResponse?> BuildPartnerContact(
        OrderV2OrderEntity order,
        bool includePartnerEmail,
        CancellationToken ct)
    {
        var partnerContactEntity = await _db.Set<OrderV2PartnerContactEntity>()
            .AsNoTracking()
            .SingleOrDefaultAsync(x => x.AccountId == order.PartnerId && x.TenantAccountId == order.ClientAccountId, ct);
        var partnerFullName = partnerContactEntity is null
            ? null
            : $"{partnerContactEntity.FirstName} {partnerContactEntity.LastName}".Trim();

        return partnerContactEntity is null
            ? null
            : new OrderPartnerContactResponse(
                FullName: string.IsNullOrWhiteSpace(partnerFullName) ? null : partnerFullName,
                Phone: NormalizeOptionalString(partnerContactEntity.Phone),
                Email: includePartnerEmail ? NormalizeOptionalString(partnerContactEntity.Email) : null);
    }

    public async Task<string?> BuildCoordinatorContact(Guid orderId, CancellationToken ct)
    {
        var assignmentEntry = await _db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == orderId && x.EventType == "SubcontractorAssigned" && x.ActorAccountId.HasValue)
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .FirstOrDefaultAsync(ct);
        if (assignmentEntry?.ActorAccountId is not Guid coordinatorAccountId)
            return null;

        var coordinatorAccount = await _iamOrdersAccountManagementPort.GetById(coordinatorAccountId, ct);
        return coordinatorAccount is null
            ? null
            : $"{coordinatorAccount.CompanyName} ({coordinatorAccount.Login})";
    }

    private static string? NormalizeOptionalString(string? value)
        => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}

public sealed record OrderStateCompanyNames(
    string ClientCompanyName,
    string ContractorCompanyName);
