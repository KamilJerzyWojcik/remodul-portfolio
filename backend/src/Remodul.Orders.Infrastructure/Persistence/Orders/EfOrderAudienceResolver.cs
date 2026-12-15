using Microsoft.EntityFrameworkCore;
using Remodul.Iam.Application.Ports;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

/// <summary>
/// Computes the union of account ids that should receive realtime notifications for an order (Z3).
/// Mirrors the per-role recipient validation used by <see cref="OrderActionPushNotifier"/> (active
/// <see cref="OrderV2ActorProfileEntity"/> rows), so realtime audience and push audience stay in sync.
/// </summary>
public sealed class EfOrderAudienceResolver(
    DbContext db,
    IIamOrdersAccountManagementPort iamOrdersAccountManagementPort,
    IOrderRecipientDirectory recipientDirectory) : IOrderAudienceResolver
{
    private readonly DbContext _db = db;
    private readonly IIamOrdersAccountManagementPort _iamOrdersAccountManagementPort = iamOrdersAccountManagementPort;
    private readonly IOrderRecipientDirectory _recipientDirectory = recipientDirectory;

    public async Task<IReadOnlyList<Guid>> ResolveAudienceAccountIds(Guid orderId, CancellationToken ct)
    {
        var order = await _db.Set<OrderV2OrderEntity>()
            .AsNoTracking()
            .SingleOrDefaultAsync(x => x.Id == orderId, ct);
        if (order is null)
            return [];

        var accountIds = new HashSet<Guid>();

        await AddPartner(order, accountIds, ct);
        await AddCoordinators(order, accountIds, ct);
        await AddWorkers(order, accountIds, ct);
        await AddSubcontractors(order, accountIds, ct);
        await AddWarehouseman(order, accountIds, ct);

        accountIds.Remove(Guid.Empty);
        return accountIds.ToList();
    }

    private async Task AddPartner(OrderV2OrderEntity order, HashSet<Guid> accountIds, CancellationToken ct)
    {
        var partnerIds = await _recipientDirectory.ResolvePartnerAccountIds(order.PartnerId, order.ClientAccountId, ct);
        foreach (var id in partnerIds)
            accountIds.Add(id);
    }

    private async Task AddCoordinators(OrderV2OrderEntity order, HashSet<Guid> accountIds, CancellationToken ct)
    {
        var coordinatorIds = await _recipientDirectory.ResolveCoordinatorAccountIds(order.ContractorAccountId, ct);
        foreach (var id in coordinatorIds)
            accountIds.Add(id);
    }

    private async Task AddWorkers(OrderV2OrderEntity order, HashSet<Guid> accountIds, CancellationToken ct)
    {
        var workerEmails = await _db.Set<OrderV2MobileAssignmentEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == order.Id && x.AssignmentType == "Worker" && x.WorkerId != null)
            .Join(
                _db.Set<OrderV2WorkerEntity>().AsNoTracking(),
                assignment => assignment.WorkerId!.Value,
                worker => worker.Id,
                (_, worker) => worker.Email)
            .Where(email => email != null && email != "")
            .Distinct()
            .ToListAsync(ct);
        if (workerEmails.Count == 0)
            return;

        var normalizedWorkerEmails = workerEmails
            .Select(NormalizeLogin)
            .ToHashSet(StringComparer.Ordinal);

        var pracownikProfileIds = await _db.Set<OrderV2ActorProfileEntity>()
            .AsNoTracking()
            .Where(x => x.TenantAccountId == order.ContractorAccountId
                        && x.OrdersRole == "Pracownik"
                        && x.IsActive)
            .Select(x => x.AccountId)
            .Distinct()
            .ToListAsync(ct);
        if (pracownikProfileIds.Count == 0)
            return;

        var accounts = await _iamOrdersAccountManagementPort.GetByIds(pracownikProfileIds, ct);
        foreach (var account in accounts.Values)
        {
            if (account.IsActive && normalizedWorkerEmails.Contains(NormalizeLogin(account.Login)))
                accountIds.Add(account.AccountId);
        }
    }

    private async Task AddSubcontractors(OrderV2OrderEntity order, HashSet<Guid> accountIds, CancellationToken ct)
    {
        var subcontractorAccountIds = await _db.Set<OrderV2MobileAssignmentEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == order.Id && x.AssignmentType == "Subcontractor" && x.SubcontractorId != null)
            .Join(
                _db.Set<OrderV2SubcontractorEntity>().AsNoTracking(),
                assignment => assignment.SubcontractorId!.Value,
                subcontractor => subcontractor.Id,
                (_, subcontractor) => new { subcontractor.AccountId, subcontractor.IsActive })
            .Where(x => x.IsActive && x.AccountId != null)
            .Select(x => x.AccountId!.Value)
            .Distinct()
            .ToListAsync(ct);

        foreach (var id in subcontractorAccountIds)
            accountIds.Add(id);
    }

    private async Task AddWarehouseman(OrderV2OrderEntity order, HashSet<Guid> accountIds, CancellationToken ct)
    {
        var warehousemanPayloadJson = await _db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == order.Id && x.EventType == "TechnicalDataUpdated")
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .Select(x => x.PayloadJson)
            .FirstOrDefaultAsync(ct);

        var warehousemanId = OrdersV2PayloadRules.ReadPayloadGuid(
            OrdersV2PayloadRules.ParsePayload(warehousemanPayloadJson),
            "warehousemanId");
        if (!warehousemanId.HasValue || warehousemanId.Value == Guid.Empty)
            return;

        // Anty-stale: tylko aktualnie aktywny magazynier tego najemcy. Zmiana magazyniera zapisuje
        // nowy TechnicalDataUpdated, więc poprzedni nie znajdzie się w audiencji kolejnych eventów.
        if (await _recipientDirectory.IsActiveWarehouseman(warehousemanId.Value, order.ClientAccountId, ct))
            accountIds.Add(warehousemanId.Value);
    }

    private static string NormalizeLogin(string value)
        => value.Trim().ToLowerInvariant();
}
