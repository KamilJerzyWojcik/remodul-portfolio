using Microsoft.EntityFrameworkCore;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class PartnerForemanContactProjectionBuilder(DbContext db)
{
    private readonly DbContext _db = db;

    public async Task<PartnerForemanContactResponse?> Build(
        OrderV2OrderEntity order,
        OrderStateResponse state,
        CancellationToken ct)
    {
        var foremanWorkerId = state.StageData.DataCollection.CoordinatorCrew.ForemanWorkerId;
        if (!foremanWorkerId.HasValue)
            foremanWorkerId = await FindLatestAssignedForemanWorker(order, ct);

        if (!foremanWorkerId.HasValue)
            foremanWorkerId = await FindForemanWorkerFromCoordinatorData(order.Id, ct);

        return foremanWorkerId.HasValue
            ? await BuildFromWorkerId(order, foremanWorkerId.Value, ct)
            : await BuildFromForemanName(order, state, ct);
    }

    private async Task<Guid?> FindLatestAssignedForemanWorker(OrderV2OrderEntity order, CancellationToken ct)
        => await _db.Set<OrderV2MobileAssignmentEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == order.Id && x.ContractorAccountId == order.ContractorAccountId && x.AssignmentType == "Worker")
            .OrderByDescending(x => x.AssignedAt)
            .ThenByDescending(x => x.Id)
            .Select(x => x.WorkerId)
            .FirstOrDefaultAsync(ct);

    private async Task<Guid?> FindForemanWorkerFromCoordinatorData(Guid orderId, CancellationToken ct)
    {
        var coordinatorDataEntry = await _db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == orderId && x.EventType == "CoordinatorDataCollectionUpdated")
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .Select(x => x.PayloadJson)
            .FirstOrDefaultAsync(ct);
        var coordinatorDataPayload = OrdersV2PayloadRules.ParsePayload(coordinatorDataEntry);
        var foremanWorkerId = OrdersV2PayloadRules.ReadPayloadGuid(coordinatorDataPayload, "foremanWorkerId");
        if (foremanWorkerId.HasValue)
            return foremanWorkerId;

        var workerIds = OrdersV2PayloadRules.ReadPayloadGuidList(coordinatorDataPayload, "workerIds");
        return workerIds.FirstOrDefault();
    }

    private async Task<PartnerForemanContactResponse?> BuildFromForemanName(
        OrderV2OrderEntity order,
        OrderStateResponse state,
        CancellationToken ct)
    {
        var foremanName = state.StageData.DataCollection.CoordinatorCrew.Foreman;
        if (string.IsNullOrWhiteSpace(foremanName))
            return null;

        var foremanByName = await _db.Set<OrderV2WorkerEntity>()
            .AsNoTracking()
            .Where(x => x.ContractorAccountId == order.ContractorAccountId)
            .Select(x => new
            {
                FullName = $"{x.FirstName} {x.LastName}".Trim(),
                x.Phone,
            })
            .SingleOrDefaultAsync(x => x.FullName == foremanName, ct);

        return foremanByName is null ? null : ToResponse(foremanByName.FullName, foremanByName.Phone);
    }

    private async Task<PartnerForemanContactResponse?> BuildFromWorkerId(
        OrderV2OrderEntity order,
        Guid foremanWorkerId,
        CancellationToken ct)
    {
        var foreman = await _db.Set<OrderV2WorkerEntity>()
            .AsNoTracking()
            .Where(x => x.ContractorAccountId == order.ContractorAccountId && x.Id == foremanWorkerId)
            .Select(x => new
            {
                FullName = $"{x.FirstName} {x.LastName}".Trim(),
                x.Phone,
            })
            .SingleOrDefaultAsync(ct);

        return foreman is null ? null : ToResponse(foreman.FullName, foreman.Phone);
    }

    private static PartnerForemanContactResponse ToResponse(string fullName, string phone)
        => new(
            FullName: fullName,
            Phone: phone,
            ContactPrompt: "Masz pytania do zlecenia? Skontaktuj sie z przypisanym brygadzista.");
}
