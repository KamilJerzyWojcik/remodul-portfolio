using Microsoft.EntityFrameworkCore;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;
using static Remodul.Orders.Infrastructure.Persistence.ForemanWorkflowPayloadJson;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class EfOrderForemanDuringObjectWritePort(
    DbContext db,
    IOrderForemanHistoryStore foremanHistoryStore)
    : IOrderForemanDuringObjectWritePort
{
    public async Task<Guid?> ResolveWarehouseObjectId(Guid orderId, string objectId, CancellationToken ct)
    {
        if (Guid.TryParse(objectId, out var parsedObjectId))
            return parsedObjectId;

        var historyPayloads = await foremanHistoryStore.FindPayloadsByObjectId(
            orderId,
            ForemanHistoryEventKind.DuringObjectUpserted,
            objectId,
            ct);

        foreach (var entry in historyPayloads)
        {
            if (!string.Equals(TryReadPayloadString(entry.PayloadJson, "objectId"), objectId, StringComparison.Ordinal))
                continue;

            return TryReadPayloadGuid(entry.PayloadJson, "warehouseObjectId");
        }

        return null;
    }

    public async Task UpsertClientWarehouseObject(
        Guid orderId,
        Guid contractorAccountId,
        Guid warehouseObjectId,
        string visibleObjectId,
        string name,
        string createdByRole,
        DateTimeOffset occurredAt,
        CancellationToken ct)
    {
        var set = db.Set<OrderV2WarehouseDeliveryObjectEntity>();
        var entity = set.Local.FirstOrDefault(
            x => x.OrderId == orderId
                 && x.ContractorAccountId == contractorAccountId
                 && x.Id == warehouseObjectId)
            ?? await set.SingleOrDefaultAsync(
                x => x.OrderId == orderId
                     && x.ContractorAccountId == contractorAccountId
                     && x.Id == warehouseObjectId,
                ct);

        if (entity is not null)
        {
            entity.Name = name;
            entity.TransportToWarehouse = true;
            entity.Tag = OrdersClientWarehouseObjectRules.Tag;
            entity.Status = OrdersClientWarehouseObjectRules.Status;
            entity.UpdatedAt = occurredAt;
            return;
        }

        var nextSequence = await set
            .Where(x => x.OrderId == orderId && x.ContractorAccountId == contractorAccountId)
            .Select(x => (int?)x.Sequence)
            .OrderByDescending(x => x)
            .FirstOrDefaultAsync(ct) ?? -1;

        set.Add(new OrderV2WarehouseDeliveryObjectEntity
        {
            Id = warehouseObjectId,
            OrderId = orderId,
            ContractorAccountId = contractorAccountId,
            Name = name,
            TransportToWarehouse = true,
            Tag = OrdersClientWarehouseObjectRules.Tag,
            Status = OrdersClientWarehouseObjectRules.Status,
            Sequence = nextSequence + 1,
            CreatedAt = occurredAt,
            CreatedByRole = string.IsNullOrWhiteSpace(createdByRole) ? "specialist" : createdByRole,
        });
    }

    public async Task<bool> DeleteClientWarehouseObject(
        Guid orderId,
        Guid contractorAccountId,
        Guid warehouseObjectId,
        CancellationToken ct)
    {
        var set = db.Set<OrderV2WarehouseDeliveryObjectEntity>();
        var entity = set.Local.FirstOrDefault(
            x => x.OrderId == orderId
                 && x.ContractorAccountId == contractorAccountId
                 && x.Id == warehouseObjectId)
            ?? await set.SingleOrDefaultAsync(
                x => x.OrderId == orderId
                     && x.ContractorAccountId == contractorAccountId
                     && x.Id == warehouseObjectId,
                ct);

        if (entity is null)
            return false;

        set.Remove(entity);
        return true;
    }

    public async Task<string?> ReadCreatedByRole(
        Guid orderId,
        Guid contractorAccountId,
        Guid warehouseObjectId,
        CancellationToken ct)
    {
        var set = db.Set<OrderV2WarehouseDeliveryObjectEntity>();
        var local = set.Local.FirstOrDefault(
            x => x.OrderId == orderId
                 && x.ContractorAccountId == contractorAccountId
                 && x.Id == warehouseObjectId);
        if (local is not null)
            return local.CreatedByRole;

        return await set
            .AsNoTracking()
            .Where(x => x.OrderId == orderId
                 && x.ContractorAccountId == contractorAccountId
                 && x.Id == warehouseObjectId)
            .Select(x => x.CreatedByRole)
            .SingleOrDefaultAsync(ct);
    }

    public async Task MarkClientWarehouseObjectAsRegular(
        Guid orderId,
        Guid contractorAccountId,
        Guid warehouseObjectId,
        CancellationToken ct)
    {
        var set = db.Set<OrderV2WarehouseDeliveryObjectEntity>();
        var entity = set.Local.FirstOrDefault(
            x => x.OrderId == orderId
                 && x.ContractorAccountId == contractorAccountId
                 && x.Id == warehouseObjectId)
            ?? await set.SingleOrDefaultAsync(
                x => x.OrderId == orderId
                     && x.ContractorAccountId == contractorAccountId
                     && x.Id == warehouseObjectId,
                ct);

        if (entity is not null)
        {
            set.Remove(entity);
        }
    }
}
