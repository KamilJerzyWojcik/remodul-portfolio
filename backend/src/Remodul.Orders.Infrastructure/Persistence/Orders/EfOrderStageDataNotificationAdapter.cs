using Microsoft.EntityFrameworkCore;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.StageData;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class EfOrderStageDataNotificationAdapter(
    DbContext db,
    OrderActionPushNotifier orderActionPushNotifier)
    : IOrderStageDataNotificationPort
{
    private readonly DbContext _db = db;
    private readonly OrderActionPushNotifier _orderActionPushNotifier = orderActionPushNotifier;

    public async Task Notify(OrderStageDataNotificationIntent intent, CancellationToken ct)
    {
        var order = await _db.Set<OrderV2OrderEntity>()
            .AsNoTracking()
            .SingleOrDefaultAsync(x => x.Id == intent.OrderId, ct);
        if (order is null)
            return;

        switch (intent.Kind)
        {
            case OrderStageDataNotificationKind.WarehousemanTaskAssigned when intent.TargetAccountId.HasValue:
                await _orderActionPushNotifier.NotifyWarehouseman(
                    order,
                    intent.TargetAccountId.Value,
                    intent.EventKind,
                    intent.Title,
                    intent.Url,
                    intent.HistoryId.ToString("D"),
                    data: null,
                    ct);
                break;

            case OrderStageDataNotificationKind.ForemanNewOrder:
                await _orderActionPushNotifier.NotifyForeman(
                    order,
                    intent.EventKind,
                    intent.Title,
                    intent.Url,
                    intent.HistoryId.ToString("D"),
                    data: null,
                    ct);
                break;
        }
    }
}
