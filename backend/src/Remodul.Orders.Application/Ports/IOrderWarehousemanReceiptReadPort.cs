using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;

namespace Remodul.Orders.Application.Ports;

public interface IOrderWarehousemanReceiptReadPort
{
    Task<OrdersUseCaseResult> DownloadReceiptSlotPreview(
        Guid orderId,
        Guid objectId,
        string slotKey,
        OrdersActorContext actor,
        CancellationToken ct);
}
