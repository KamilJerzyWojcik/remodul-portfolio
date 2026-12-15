using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class EfOrdersReadRuntimeAdapter(
    OrdersListQueryHandlerEf ordersListQueryHandler,
    OrderDetailsQueryHandlerEf orderDetailsQueryHandler,
    WarehousemanObjectDetailsQueryHandlerEf warehousemanObjectDetailsQueryHandler,
    WarehousemanReceiptQueryHandlerEf warehousemanReceiptQueryHandler,
    OrderHistoryQueryHandlerEf orderHistoryQueryHandler,
    OrderCoordinatorTimelineQueryHandlerEf orderCoordinatorTimelineQueryHandler,
    OrderForemanWorkflowQueryHandlerEf orderForemanWorkflowQueryHandler)
    : IOrdersListReadPort, IOrderDetailsReadPort, IOrderHistoryReadPort, IOrderCoordinatorTimelineReadPort, IOrderForemanWorkflowReadPort, IOrderWarehousemanReceiptReadPort
{
    private readonly OrdersListQueryHandlerEf _ordersListQueryHandler = ordersListQueryHandler;
    private readonly OrderDetailsQueryHandlerEf _orderDetailsQueryHandler = orderDetailsQueryHandler;
    private readonly WarehousemanObjectDetailsQueryHandlerEf _warehousemanObjectDetailsQueryHandler = warehousemanObjectDetailsQueryHandler;
    private readonly WarehousemanReceiptQueryHandlerEf _warehousemanReceiptQueryHandler = warehousemanReceiptQueryHandler;
    private readonly OrderHistoryQueryHandlerEf _orderHistoryQueryHandler = orderHistoryQueryHandler;
    private readonly OrderCoordinatorTimelineQueryHandlerEf _orderCoordinatorTimelineQueryHandler = orderCoordinatorTimelineQueryHandler;
    private readonly OrderForemanWorkflowQueryHandlerEf _orderForemanWorkflowQueryHandler = orderForemanWorkflowQueryHandler;

    public Task<OrdersUseCaseResult> ListOrders(
        OrdersActorContext actor,
        string? status,
        bool? requiresAction,
        CancellationToken ct)
        => _ordersListQueryHandler.ListOrders(actor, status, requiresAction, ct);

    public Task<OrdersUseCaseResult> GetOrder(Guid orderId, OrdersActorContext actor, CancellationToken ct)
        => _orderDetailsQueryHandler.GetOrder(orderId, actor, ct);

    public Task<OrdersUseCaseResult> GetWarehousemanObjectDetail(
        Guid orderId,
        Guid objectId,
        OrdersActorContext actor,
        CancellationToken ct)
        => _warehousemanObjectDetailsQueryHandler.Get(orderId, objectId, actor, ct);

    public Task<OrdersUseCaseResult> GetPartnerView(Guid orderId, OrdersActorContext actor, CancellationToken ct)
        => _orderDetailsQueryHandler.GetPartnerView(orderId, actor, ct);

    public Task<OrdersUseCaseResult> DownloadReceiptSlotPreview(
        Guid orderId,
        Guid objectId,
        string slotKey,
        OrdersActorContext actor,
        CancellationToken ct)
        => _warehousemanReceiptQueryHandler.DownloadReceiptSlotPreview(orderId, objectId, slotKey, actor, ct);

    public Task<OrdersUseCaseResult> GetOrderHistory(Guid orderId, OrdersActorContext actor, CancellationToken ct)
        => _orderHistoryQueryHandler.GetOrderHistory(orderId, actor, ct);

    public Task<OrdersUseCaseResult> GetCoordinatorTimeline(Guid orderId, OrdersActorContext actor, CancellationToken ct)
        => _orderCoordinatorTimelineQueryHandler.GetCoordinatorTimeline(orderId, actor, ct);

    public Task<OrdersUseCaseResult> GetForemanWorkflow(Guid orderId, OrdersActorContext actor, CancellationToken ct)
        => _orderForemanWorkflowQueryHandler.GetForemanWorkflow(orderId, actor, ct);

    public Task<OrdersUseCaseResult> GetForemanWorkflowStatus(Guid orderId, OrdersActorContext actor, CancellationToken ct)
        => _orderForemanWorkflowQueryHandler.GetForemanWorkflowStatus(orderId, actor, ct);

    public Task<OrdersUseCaseResult> DownloadForemanMediaPreview(
        Guid orderId,
        string mediaId,
        OrdersActorContext actor,
        CancellationToken ct)
        => _orderForemanWorkflowQueryHandler.DownloadForemanMediaPreview(orderId, mediaId, actor, ct);
}
