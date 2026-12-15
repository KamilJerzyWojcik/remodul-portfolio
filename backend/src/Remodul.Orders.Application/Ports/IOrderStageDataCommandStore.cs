using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.StageData;

namespace Remodul.Orders.Application.Ports;

public interface IOrderStageDataCommandStore
{
    Task<OrderStageDataOrder?> LoadOrder(Guid orderId, CancellationToken ct);

    Task<bool> IsOrderInActorScope(OrdersActorContext actor, Guid orderId, CancellationToken ct);

    Task<OrderStageDataHistoryEntry?> GetLatestHistoryEntry(
        Guid orderId,
        OrderStageDataHistoryEventKind eventKind,
        CancellationToken ct);

    Task<OrderStageDataWarehousemanCandidate?> FindWarehouseman(
        Guid tenantAccountId,
        Guid warehousemanAccountId,
        CancellationToken ct);

    Task<bool> ClearWarehouseDeliveryObjects(Guid orderId, Guid contractorAccountId, CancellationToken ct);

    Guid AppendHistory(
        Guid orderId,
        OrdersActorContext actor,
        OrderStageDataHistoryEventKind eventKind,
        object? payload = null);

    Task<OrderStageDataSubcontractorAssignment?> FindSubcontractorAssignment(
        Guid orderId,
        Guid contractorAccountId,
        CancellationToken ct);

    Task<bool> ActiveSubcontractorExists(
        Guid contractorAccountId,
        Guid subcontractorId,
        CancellationToken ct);

    Task<IReadOnlyList<OrderStageDataWorkerCandidate>> FindActiveOwnWorkers(
        Guid contractorAccountId,
        IReadOnlyCollection<Guid> workerIds,
        CancellationToken ct);

    Task<Guid?> GetCurrentForemanWorkerId(
        Guid orderId,
        Guid contractorAccountId,
        CancellationToken ct);

    Task UpsertWorkerMobileAssignment(
        Guid orderId,
        Guid contractorAccountId,
        Guid workerId,
        DateTimeOffset assignedAt,
        CancellationToken ct);

    void UpdateOrderLocation(Guid orderId, string location);

    void UpdateOrderBusinessStatus(Guid orderId, string businessStatus);

    void UpdateOrderFormStage(Guid orderId, string formStage, DateTimeOffset updatedAt);

    Task SaveChanges(CancellationToken ct);
}
