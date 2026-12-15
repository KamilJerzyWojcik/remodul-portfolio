using Microsoft.EntityFrameworkCore;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class OrderStateWarehouseDeliveryProjectionBuilder(
    DbContext db,
    WarehousemanTaskStateReader warehousemanTaskStateReader)
{
    private readonly DbContext _db = db;
    private readonly WarehousemanTaskStateReader _warehousemanTaskStateReader = warehousemanTaskStateReader;

    public async Task<List<OrderWarehouseDeliveryObjectResponse>> Build(OrderV2OrderEntity order, CancellationToken ct)
    {
        var warehouseDeliveryObjects = await _db.Set<OrderV2WarehouseDeliveryObjectEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == order.Id && x.ContractorAccountId == order.ContractorAccountId)
            .OrderBy(x => x.Sequence)
            .ThenBy(x => x.CreatedAt)
            .ToListAsync(ct);
        var receiptSeriesStatuses = await _warehousemanTaskStateReader.GetReceiptSeriesStatuses(order.Id, ct);

        return warehouseDeliveryObjects
            .Select(x => new OrderWarehouseDeliveryObjectResponse(
                x.Id,
                x.Name,
                x.Tag,
                x.Status,
                x.TransportToWarehouse,
                x.Sequence,
                x.TransportToWarehouse && receiptSeriesStatuses.TryGetValue(x.Id, out var receiptSeriesStatus)
                    ? receiptSeriesStatus
                    : x.TransportToWarehouse ? "empty" : "not_required"))
            .ToList();
    }
}
