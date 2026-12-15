using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;

namespace Remodul.Orders.Application.Ports;

public interface IOrderWarehousemanReceiptWritePort
{
    Task<OrdersUseCaseResult> SaveReceiptSlotContent(
        Guid orderId,
        Guid objectId,
        string slotKey,
        string contentType,
        Stream content,
        long? contentLength,
        OrdersActorContext actor,
        CancellationToken ct);

    Task<OrdersUseCaseResult> CompleteTask(
        Guid orderId,
        OrdersActorContext actor,
        CancellationToken ct);

    Task<OrdersUseCaseResult> CancelTask(
        Guid orderId,
        OrdersActorContext actor,
        CancellationToken ct);
}
