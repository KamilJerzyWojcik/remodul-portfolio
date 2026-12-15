using Microsoft.EntityFrameworkCore;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class DuringObjectTopologyReader(
    DbContext db,
    DuringObjectIdentityReader identityReader,
    IOrderForemanHistoryStore foremanHistoryStore)
    : IOrderForemanDuringTopologyReadPort
{
    private readonly DbContext _db = db;
    private readonly DuringObjectIdentityReader _identityReader = identityReader;
    private readonly IOrderForemanHistoryStore _foremanHistoryStore = foremanHistoryStore;

    internal async Task<DuringObjectTopologySnapshot> Read(Guid orderId, CancellationToken ct)
    {
        var warehouseObjects = await _db.Set<OrderV2WarehouseDeliveryObjectEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == orderId)
            .OrderBy(x => x.Sequence)
            .ThenBy(x => x.CreatedAt)
            .ThenBy(x => x.Id)
            .ToListAsync(ct);

        var history = await _foremanHistoryStore.FindEventPayloads(
            orderId,
            [
                ForemanHistoryEventKind.DuringObjectUpserted,
                ForemanHistoryEventKind.DuringObjectCancelled,
                ForemanHistoryEventKind.DuringObjectCancellationRestored,
                ForemanHistoryEventKind.DuringObjectDeleted,
                ForemanHistoryEventKind.DuringShotUpserted,
            ],
            ct);

        if (history.Count == 0 && warehouseObjects.Count == 0)
        {
            return DuringObjectTopologySnapshot.Empty;
        }

        var deletedObjectIds = new HashSet<string>(StringComparer.Ordinal);
        foreach (var entry in history)
        {
            if (entry.EventKind != ForemanHistoryEventKind.DuringObjectDeleted)
                continue;
            var deletedId = ReadPayloadString(entry.PayloadJson, "objectId");
            if (!string.IsNullOrWhiteSpace(deletedId))
                deletedObjectIds.Add(deletedId);
        }

        var identities = await _identityReader.LoadAll(orderId, ct);
        var identityByWarehouseObjectId = identities.ToDictionary(x => x.WarehouseObjectId);
        var objects = new Dictionary<string, DuringObjectTopologyItem>(StringComparer.Ordinal);
        var latestShots = new Dictionary<(string ObjectId, string ShotKey), DuringObjectTopologyShot>();

        foreach (var entry in history)
        {
            if (entry.EventKind == ForemanHistoryEventKind.DuringObjectDeleted)
                continue;
            if (entry.EventKind == ForemanHistoryEventKind.DuringObjectUpserted)
            {
                var objectId = ReadPayloadString(entry.PayloadJson, "objectId");
                var name = ReadPayloadString(entry.PayloadJson, "name");
                if (string.IsNullOrWhiteSpace(objectId) || string.IsNullOrWhiteSpace(name))
                {
                    continue;
                }

                var isClientWarehouse = ReadPayloadBool(entry.PayloadJson, "isClientWarehouse");
                var isMissingOnStore = ReadPayloadBool(entry.PayloadJson, "isMissingOnStore");
                var warehouseObjectId = ReadPayloadGuid(entry.PayloadJson, "warehouseObjectId");
                if (!warehouseObjectId.HasValue
                    && isClientWarehouse
                    && Guid.TryParse(objectId, out var guidBackedObjectId))
                {
                    warehouseObjectId = guidBackedObjectId;
                }

                var payloadCreatedByRole = ReadPayloadString(entry.PayloadJson, "createdByRole");
                if (!objects.TryGetValue(objectId, out var current))
                {
                    current = new DuringObjectTopologyItem(
                        ObjectId: objectId,
                        Name: name,
                        CreatedAt: entry.OccurredAt,
                        IsClientWarehouse: isClientWarehouse,
                        IsMissingOnStore: isMissingOnStore,
                        Cancellation: null,
                        Tag: null,
                        StatusLabel: null,
                        WarehouseObjectId: warehouseObjectId,
                        CreatedByRole: payloadCreatedByRole
                            ?? (string.Equals(entry.ActorRole, "Pracownik", StringComparison.Ordinal) ? "foreman" : null));
                }
                else
                {
                    current = current with
                    {
                        Name = name,
                        IsClientWarehouse = isClientWarehouse,
                        IsMissingOnStore = isMissingOnStore,
                        Cancellation = isMissingOnStore ? null : current.Cancellation,
                        WarehouseObjectId = warehouseObjectId ?? current.WarehouseObjectId,
                        CreatedByRole = payloadCreatedByRole ?? current.CreatedByRole,
                    };
                }

                objects[objectId] = current;
                continue;
            }

            if (entry.EventKind is ForemanHistoryEventKind.DuringObjectCancelled or ForemanHistoryEventKind.DuringObjectCancellationRestored)
            {
                var objectId = ReadPayloadString(entry.PayloadJson, "objectId");
                if (string.IsNullOrWhiteSpace(objectId))
                {
                    continue;
                }

                if (!objects.TryGetValue(objectId, out var current))
                {
                    current = new DuringObjectTopologyItem(
                        ObjectId: objectId,
                        Name: objectId,
                        CreatedAt: entry.OccurredAt,
                        IsClientWarehouse: false,
                        IsMissingOnStore: false,
                        Cancellation: null,
                        Tag: null,
                        StatusLabel: null,
                        WarehouseObjectId: null);
                }

                if (entry.EventKind == ForemanHistoryEventKind.DuringObjectCancellationRestored)
                {
                    objects[objectId] = current with { Cancellation = null };
                    continue;
                }

                var reason = ReadPayloadString(entry.PayloadJson, "reason");
                if (string.IsNullOrWhiteSpace(reason))
                {
                    continue;
                }

                objects[objectId] = current with
                {
                    IsMissingOnStore = false,
                    Cancellation = new ForemanDuringObjectCancellation(
                        reason,
                        entry.OccurredAt,
                        entry.ActorRole),
                };
                continue;
            }

            var shotObjectId = ReadPayloadString(entry.PayloadJson, "objectId");
            var shotKey = ReadPayloadString(entry.PayloadJson, "shotKey");
            if (string.IsNullOrWhiteSpace(shotObjectId) || !IsDuringShotKey(shotKey))
            {
                continue;
            }

            latestShots[(shotObjectId, shotKey!)] = new DuringObjectTopologyShot(
                ObjectId: shotObjectId,
                ShotKey: shotKey!,
                ClientPhotoId: ReadPayloadString(entry.PayloadJson, "clientPhotoId"),
                MediaId: ReadPayloadString(entry.PayloadJson, "mediaId"),
                OccurredAt: entry.OccurredAt);

            if (!objects.ContainsKey(shotObjectId))
            {
                objects[shotObjectId] = new DuringObjectTopologyItem(
                    ObjectId: shotObjectId,
                    Name: shotObjectId,
                    CreatedAt: entry.OccurredAt,
                    IsClientWarehouse: false,
                    IsMissingOnStore: false,
                    Cancellation: null,
                    Tag: null,
                    StatusLabel: null,
                    WarehouseObjectId: null);
            }
        }

        foreach (var warehouseObject in warehouseObjects)
        {
            identityByWarehouseObjectId.TryGetValue(warehouseObject.Id, out var identity);
            var objectId = identity?.VisibleObjectId ?? warehouseObject.Id.ToString();
            var isClientWarehouse = identity?.IsClientWarehouse ?? warehouseObject.TransportToWarehouse;
            if (objects.TryGetValue(objectId, out var current))
            {
                objects[objectId] = current with
                {
                    Name = string.IsNullOrWhiteSpace(current.Name) || string.Equals(current.Name, current.ObjectId, StringComparison.Ordinal)
                        ? warehouseObject.Name
                        : current.Name,
                    IsClientWarehouse = current.IsClientWarehouse || isClientWarehouse,
                    Tag = string.IsNullOrWhiteSpace(warehouseObject.Tag) ? current.Tag : warehouseObject.Tag,
                    StatusLabel = string.IsNullOrWhiteSpace(warehouseObject.Status) ? current.StatusLabel : warehouseObject.Status,
                    WarehouseObjectId = warehouseObject.Id,
                    CreatedByRole = warehouseObject.CreatedByRole,
                };
                continue;
            }

            objects[objectId] = new DuringObjectTopologyItem(
                ObjectId: objectId,
                Name: warehouseObject.Name,
                CreatedAt: warehouseObject.CreatedAt,
                IsClientWarehouse: isClientWarehouse,
                IsMissingOnStore: false,
                Cancellation: null,
                Tag: string.IsNullOrWhiteSpace(warehouseObject.Tag) ? null : warehouseObject.Tag,
                StatusLabel: string.IsNullOrWhiteSpace(warehouseObject.Status) ? null : warehouseObject.Status,
                WarehouseObjectId: warehouseObject.Id,
                CreatedByRole: warehouseObject.CreatedByRole);
        }

        foreach (var deletedId in deletedObjectIds)
        {
            objects.Remove(deletedId);
        }
        foreach (var shotKey in latestShots.Keys.ToList())
        {
            if (deletedObjectIds.Contains(shotKey.ObjectId))
                latestShots.Remove(shotKey);
        }

        if (objects.Count == 0)
        {
            return DuringObjectTopologySnapshot.Empty;
        }

        return new DuringObjectTopologySnapshot(
            objects.Values
                .OrderBy(x => x.CreatedAt)
                .ThenBy(x => x.Name, StringComparer.OrdinalIgnoreCase)
                .ToList(),
            latestShots);
    }

    private static string? ReadPayloadString(string? payloadJson, string key)
    {
        var payload = OrdersV2PayloadRules.ParsePayload(payloadJson);
        var value = OrdersV2PayloadRules.ReadPayloadString(payload, key);
        return string.IsNullOrWhiteSpace(value) ? null : value.Trim();
    }

    private static bool ReadPayloadBool(string? payloadJson, string key)
    {
        var payload = OrdersV2PayloadRules.ParsePayload(payloadJson);
        return OrdersV2PayloadRules.ReadPayloadBool(payload, key);
    }

    private static Guid? ReadPayloadGuid(string? payloadJson, string key)
    {
        var payload = OrdersV2PayloadRules.ParsePayload(payloadJson);
        return OrdersV2PayloadRules.ReadPayloadGuid(payload, key);
    }

    private static bool IsDuringShotKey(string? shotKey)
        => shotKey is not null
           && (string.Equals(shotKey, "front", StringComparison.OrdinalIgnoreCase)
               || string.Equals(shotKey, "left", StringComparison.OrdinalIgnoreCase)
               || string.Equals(shotKey, "right", StringComparison.OrdinalIgnoreCase)
               || string.Equals(shotKey, "back", StringComparison.OrdinalIgnoreCase));

    async Task<ForemanDuringTopologySnapshot> IOrderForemanDuringTopologyReadPort.Read(Guid orderId, CancellationToken ct)
    {
        var snapshot = await Read(orderId, ct);
        return new ForemanDuringTopologySnapshot(
            snapshot.Objects
                .Select(item => new ForemanDuringTopologyObject(
                    item.ObjectId,
                    item.Name,
                    item.CreatedAt,
                    item.IsClientWarehouse,
                    item.IsMissingOnStore,
                    item.Tag,
                    item.StatusLabel,
                    item.WarehouseObjectId,
                    item.Cancellation,
                    item.CreatedByRole))
                .ToList(),
            snapshot.LatestShots.ToDictionary(
                entry => entry.Key,
                entry => new ForemanDuringTopologyShot(
                    entry.Value.ObjectId,
                    entry.Value.ShotKey,
                    entry.Value.ClientPhotoId,
                    entry.Value.MediaId,
                    entry.Value.OccurredAt)));
    }
}

internal sealed record DuringObjectTopologySnapshot(
    IReadOnlyList<DuringObjectTopologyItem> Objects,
    IReadOnlyDictionary<(string ObjectId, string ShotKey), DuringObjectTopologyShot> LatestShots)
{
    public static DuringObjectTopologySnapshot Empty { get; } = new(
        [],
        new Dictionary<(string ObjectId, string ShotKey), DuringObjectTopologyShot>());
}

internal sealed record DuringObjectTopologyItem(
    string ObjectId,
    string Name,
    DateTimeOffset CreatedAt,
    bool IsClientWarehouse,
    bool IsMissingOnStore,
    ForemanDuringObjectCancellation? Cancellation,
    string? Tag,
    string? StatusLabel,
    Guid? WarehouseObjectId,
    string? CreatedByRole = null);

internal sealed record DuringObjectTopologyShot(
    string ObjectId,
    string ShotKey,
    string? ClientPhotoId,
    string? MediaId,
    DateTimeOffset OccurredAt);
