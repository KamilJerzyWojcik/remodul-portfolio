using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Remodul.Iam.Application.Ports;
using Remodul.Notifications.Application.Orders;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class OrderActionPushNotifier(
    DbContext db,
    IOrderActionRequiredPushDispatcher dispatcher,
    IIamOrdersAccountManagementPort iamOrdersAccountManagementPort,
    IOrderRecipientDirectory recipientDirectory,
    ILogger<OrderActionPushNotifier> logger)
{
    private const string GenericBody = "Otworz Remodul, aby zobaczyc szczegoly.";

    private readonly DbContext _db = db;
    private readonly IOrderActionRequiredPushDispatcher _dispatcher = dispatcher;
    private readonly IIamOrdersAccountManagementPort _iamOrdersAccountManagementPort = iamOrdersAccountManagementPort;
    private readonly IOrderRecipientDirectory _recipientDirectory = recipientDirectory;
    private readonly ILogger<OrderActionPushNotifier> _logger = logger;

    public async Task NotifyPartner(
        OrderV2OrderEntity order,
        string eventKind,
        string title,
        string url,
        string version,
        IReadOnlyDictionary<string, string?>? data,
        CancellationToken ct)
    {
        var targetAccountIds = await ResolvePartnerAccountIds(order, ct);
        await Dispatch(
            order,
            OrderActionRequiredPushChannelNames.PartnerActions,
            eventKind,
            title,
            url,
            version,
            targetAccountIds,
            data,
            ct);
    }

    public async Task NotifyWarehouseman(
        OrderV2OrderEntity order,
        Guid warehousemanId,
        string eventKind,
        string title,
        string url,
        string version,
        IReadOnlyDictionary<string, string?>? data,
        CancellationToken ct)
    {
        var targetAccountIds = await ResolveWarehousemanAccountIds(order, warehousemanId, ct);
        await Dispatch(
            order,
            OrderActionRequiredPushChannelNames.WarehousemanActions,
            eventKind,
            title,
            url,
            version,
            targetAccountIds,
            data,
            ct);
    }

    public async Task NotifyForeman(
        OrderV2OrderEntity order,
        string eventKind,
        string title,
        string url,
        string version,
        IReadOnlyDictionary<string, string?>? data,
        CancellationToken ct)
    {
        var targetAccountIds = await ResolveForemanAccountIds(order, ct);
        await Dispatch(
            order,
            OrderActionRequiredPushChannelNames.ForemanActions,
            eventKind,
            title,
            url,
            version,
            targetAccountIds,
            data,
            ct);
    }

    public async Task NotifyCoordinators(
        OrderV2OrderEntity order,
        string eventKind,
        string title,
        string url,
        string version,
        IReadOnlyDictionary<string, string?>? data,
        CancellationToken ct)
    {
        var targetAccountIds = await ResolveCoordinatorAccountIds(order, ct);
        await Dispatch(
            order,
            OrderActionRequiredPushChannelNames.CoordinatorAlerts,
            eventKind,
            title,
            url,
            version,
            targetAccountIds,
            data,
            ct);
    }

    private async Task Dispatch(
        OrderV2OrderEntity order,
        string channel,
        string eventKind,
        string title,
        string url,
        string version,
        IReadOnlyCollection<Guid> targetAccountIds,
        IReadOnlyDictionary<string, string?>? data,
        CancellationToken ct)
    {
        if (targetAccountIds.Count == 0)
            return;

        try
        {
            await _dispatcher.Dispatch(
                new OrderActionRequiredPushDispatchRequest(
                    channel,
                    order.Id,
                    eventKind,
                    title,
                    GenericBody,
                    url,
                    targetAccountIds,
                    version,
                    data),
                ct);
        }
        catch (Exception exception)
        {
            _logger.LogWarning(
                exception,
                "Order action push dispatch failed for order {OrderId} event {EventKind}.",
                order.Id,
                eventKind);
        }
    }

    // Partner / Koordynator / aktywny Magazynier — wspólne reguły z realtime przez IOrderRecipientDirectory,
    // żeby audiencja push i realtime nie rozjechała się przy zmianie reguł aktywności.
    private async Task<IReadOnlyCollection<Guid>> ResolvePartnerAccountIds(OrderV2OrderEntity order, CancellationToken ct)
        => await _recipientDirectory.ResolvePartnerAccountIds(order.PartnerId, order.ClientAccountId, ct);

    private async Task<IReadOnlyCollection<Guid>> ResolveWarehousemanAccountIds(
        OrderV2OrderEntity order,
        Guid warehousemanId,
        CancellationToken ct)
        => await _recipientDirectory.IsActiveWarehouseman(warehousemanId, order.ClientAccountId, ct)
            ? [warehousemanId]
            : [];

    private async Task<IReadOnlyCollection<Guid>> ResolveCoordinatorAccountIds(OrderV2OrderEntity order, CancellationToken ct)
        => await _recipientDirectory.ResolveCoordinatorAccountIds(order.ContractorAccountId, ct);

    private async Task<IReadOnlyCollection<Guid>> ResolveForemanAccountIds(OrderV2OrderEntity order, CancellationToken ct)
    {
        var assignment = await _db.Set<OrderV2MobileAssignmentEntity>()
            .AsNoTracking()
            .SingleOrDefaultAsync(
                x => x.OrderId == order.Id
                     && x.ContractorAccountId == order.ContractorAccountId
                     && x.AssignmentType == "Worker"
                     && x.WorkerId.HasValue,
                ct);
        if (assignment?.WorkerId is null)
            return [];

        var worker = await _db.Set<OrderV2WorkerEntity>()
            .AsNoTracking()
            .SingleOrDefaultAsync(
                x => x.Id == assignment.WorkerId.Value
                     && x.ContractorAccountId == order.ContractorAccountId
                     && x.IsActive,
                ct);
        if (worker is null || string.IsNullOrWhiteSpace(worker.Email))
            return [];

        var profileIds = await _db.Set<OrderV2ActorProfileEntity>()
            .AsNoTracking()
            .Where(x => x.TenantAccountId == order.ContractorAccountId
                        && x.OrdersRole == "Pracownik"
                        && x.IsActive)
            .Select(x => x.AccountId)
            .Distinct()
            .ToListAsync(ct);
        if (profileIds.Count == 0)
            return [];

        var accounts = await _iamOrdersAccountManagementPort.GetByIds(profileIds, ct);
        var normalizedWorkerEmail = NormalizeLogin(worker.Email);
        return accounts.Values
            .Where(x => x.IsActive && string.Equals(NormalizeLogin(x.Login), normalizedWorkerEmail, StringComparison.Ordinal))
            .Select(x => x.AccountId)
            .Distinct()
            .ToList();
    }

    private static string NormalizeLogin(string value)
        => value.Trim().ToLowerInvariant();
}
