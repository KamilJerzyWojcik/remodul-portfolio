using Microsoft.EntityFrameworkCore;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class DuringObjectIdentityReader(DbContext db, IOrderForemanHistoryStore foremanHistoryStore)
{
    private readonly DbContext _db = db;
    private readonly IOrderForemanHistoryStore _foremanHistoryStore = foremanHistoryStore;

    public async Task<IReadOnlyList<DuringObjectIdentitySnapshot>> LoadAll(Guid orderId, CancellationToken ct)
    {
        var warehouseObjects = await _db.Set<OrderV2WarehouseDeliveryObjectEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == orderId)
            .OrderBy(x => x.Sequence)
            .ThenBy(x => x.CreatedAt)
            .ThenBy(x => x.Id)
            .Select(x => new
            {
                x.Id,
                x.TransportToWarehouse,
            })
            .ToListAsync(ct);

        if (warehouseObjects.Count == 0)
            return [];

        var identities = warehouseObjects.ToDictionary(
            x => x.Id,
            x =>
            {
                var builder = new DuringObjectIdentityBuilder(x.Id, x.TransportToWarehouse);
                builder.AddAlias(x.Id.ToString());
                return builder;
            });

        var upsertEntries = await _foremanHistoryStore.FindEventPayloads(
            orderId,
            [ForemanHistoryEventKind.DuringObjectUpserted],
            ct);

        foreach (var entry in upsertEntries)
        {
            var payload = OrdersV2PayloadRules.ParsePayload(entry.PayloadJson);
            var objectId = ReadPayloadString(payload, "objectId");
            if (string.IsNullOrWhiteSpace(objectId))
                continue;

            var isClientWarehouse = OrdersV2PayloadRules.ReadPayloadBool(payload, "isClientWarehouse");
            var warehouseObjectId = OrdersV2PayloadRules.ReadPayloadGuid(payload, "warehouseObjectId");
            if (!warehouseObjectId.HasValue
                && isClientWarehouse
                && Guid.TryParse(objectId, out var guidBackedObjectId))
            {
                warehouseObjectId = guidBackedObjectId;
            }

            if (!warehouseObjectId.HasValue || !identities.TryGetValue(warehouseObjectId.Value, out var identity))
                continue;

            identity.AddAlias(objectId);
            identity.VisibleObjectId = objectId;
            identity.IsClientWarehouse = identity.IsClientWarehouse || isClientWarehouse;
        }

        return identities.Values
            .Select(x => x.Build())
            .ToList();
    }

    public async Task<DuringObjectIdentitySnapshot?> LoadByWarehouseObjectId(
        Guid orderId,
        Guid warehouseObjectId,
        CancellationToken ct)
    {
        var identities = await LoadAll(orderId, ct);
        return identities.SingleOrDefault(x => x.WarehouseObjectId == warehouseObjectId);
    }

    private static string? ReadPayloadString(System.Text.Json.Nodes.JsonObject? payload, string key)
    {
        var value = OrdersV2PayloadRules.ReadPayloadString(payload, key);
        return string.IsNullOrWhiteSpace(value) ? null : value.Trim();
    }

    private sealed class DuringObjectIdentityBuilder(Guid warehouseObjectId, bool isClientWarehouse)
    {
        private readonly HashSet<string> _aliases = new(StringComparer.Ordinal);

        public Guid WarehouseObjectId { get; } = warehouseObjectId;

        public string VisibleObjectId { get; set; } = warehouseObjectId.ToString();

        public bool IsClientWarehouse { get; set; } = isClientWarehouse;

        public void AddAlias(string alias)
        {
            if (!string.IsNullOrWhiteSpace(alias))
                _aliases.Add(alias.Trim());
        }

        public DuringObjectIdentitySnapshot Build()
            => new(
                WarehouseObjectId,
                VisibleObjectId,
                IsClientWarehouse,
                _aliases.Order(StringComparer.Ordinal).ToList());
    }
}

public sealed record DuringObjectIdentitySnapshot(
    Guid WarehouseObjectId,
    string VisibleObjectId,
    bool IsClientWarehouse,
    IReadOnlyCollection<string> Aliases);
