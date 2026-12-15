using System.Text.Json.Nodes;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class EfOrdersCommandRuntimeAdapter(
    OrdersCreateOrderCommandHandlerEf createOrderCommandHandler,
    OrdersUpdateStageDataCommandHandlerEf updateStageDataCommandHandler,
    OrdersReplaceWarehouseDeliveryObjectsCommandHandlerEf replaceWarehouseDeliveryObjectsCommandHandler,
    OrdersTransitionStatusCommandHandlerEf transitionStatusCommandHandler,
    OrdersExceptionDecisionCommandHandlerEf exceptionDecisionCommandHandler,
    WarehousemanReceiptCommandHandlerEf warehousemanReceiptCommandHandler,
    IOrdersUnitOfWork ordersUnitOfWork,
    OrdersRealtimeNotificationFactory ordersRealtimeNotificationFactory)
    : IOrderWritePort, IOrderTransitionPort, IOrderExceptionDecisionPort, IOrderWarehousemanReceiptWritePort
{
    private readonly OrdersCreateOrderCommandHandlerEf _createOrderCommandHandler = createOrderCommandHandler;
    private readonly OrdersUpdateStageDataCommandHandlerEf _updateStageDataCommandHandler = updateStageDataCommandHandler;
    private readonly OrdersReplaceWarehouseDeliveryObjectsCommandHandlerEf _replaceWarehouseDeliveryObjectsCommandHandler = replaceWarehouseDeliveryObjectsCommandHandler;
    private readonly OrdersTransitionStatusCommandHandlerEf _transitionStatusCommandHandler = transitionStatusCommandHandler;
    private readonly OrdersExceptionDecisionCommandHandlerEf _exceptionDecisionCommandHandler = exceptionDecisionCommandHandler;
    private readonly WarehousemanReceiptCommandHandlerEf _warehousemanReceiptCommandHandler = warehousemanReceiptCommandHandler;
    private readonly IOrdersUnitOfWork _ordersUnitOfWork = ordersUnitOfWork;
    private readonly OrdersRealtimeNotificationFactory _ordersRealtimeNotificationFactory = ordersRealtimeNotificationFactory;

    public Task<OrdersUseCaseResult> CreateOrder(
        string orderType,
        Guid executorCompanyId,
        Guid partnerId,
        string location,
        string sapNumber,
        string executionDate,
        bool? exceptionMode,
        string? exceptionJustification,
        OrdersActorContext actor,
        CancellationToken ct)
        => _createOrderCommandHandler.CreateOrder(
            orderType,
            executorCompanyId,
            partnerId,
            location,
            sapNumber,
            executionDate,
            exceptionMode,
            exceptionJustification,
            actor,
            ct);

    public Task<OrdersUseCaseResult> UpdateStageData(
        Guid orderId,
        string stage,
        JsonObject payload,
        OrdersActorContext actor,
        CancellationToken ct)
        => ExecuteWorkflowMutation(
            orderId,
            () => _updateStageDataCommandHandler.UpdateStageData(orderId, stage, payload, actor, ct),
            ct);

    public Task<OrdersUseCaseResult> ReplaceWarehouseDeliveryObjects(
        Guid orderId,
        IReadOnlyList<OrderWarehouseDeliveryObjectInput> items,
        IReadOnlyList<OrderDisposalObject> disposalItems,
        OrdersActorContext actor,
        CancellationToken ct)
        => ExecuteWorkflowMutation(
            orderId,
            () => _replaceWarehouseDeliveryObjectsCommandHandler.ReplaceWarehouseDeliveryObjects(orderId, items, disposalItems, actor, ct),
            ct);

    public Task<OrdersUseCaseResult> TransitionOrderStatus(
        Guid orderId,
        OrderTransitionAction transitionAction,
        OrdersActorContext actor,
        CancellationToken ct)
        => ExecuteWorkflowMutation(
            orderId,
            () => _transitionStatusCommandHandler.TransitionOrderStatus(orderId, transitionAction, actor, ct),
            ct);

    public Task<OrdersUseCaseResult> DecideException(
        Guid orderId,
        OrderExceptionDecision decision,
        string? reason,
        OrdersActorContext actor,
        CancellationToken ct)
        => _exceptionDecisionCommandHandler.DecideException(orderId, decision, reason, actor, ct);

    public Task<OrdersUseCaseResult> SaveReceiptSlotContent(
        Guid orderId,
        Guid objectId,
        string slotKey,
        string contentType,
        Stream content,
        long? contentLength,
        OrdersActorContext actor,
        CancellationToken ct)
        => ExecuteWorkflowMutation(
            orderId,
            () => _warehousemanReceiptCommandHandler.SaveReceiptSlotContent(orderId, objectId, slotKey, contentType, content, contentLength, actor, ct),
            ct);

    public Task<OrdersUseCaseResult> CompleteTask(
        Guid orderId,
        OrdersActorContext actor,
        CancellationToken ct)
        => ExecuteWorkflowMutation(
            orderId,
            () => _warehousemanReceiptCommandHandler.CompleteTask(orderId, actor, ct),
            ct);

    public Task<OrdersUseCaseResult> CancelTask(
        Guid orderId,
        OrdersActorContext actor,
        CancellationToken ct)
        => ExecuteWorkflowMutation(
            orderId,
            () => _warehousemanReceiptCommandHandler.CancelTask(orderId, actor, ct),
            ct);

    // The mutation and its realtime event commit in one transaction (Z1): the workflow event row exists
    // iff the mutation committed, and the dispatcher is signalled only after a successful commit.
    private Task<OrdersUseCaseResult> ExecuteWorkflowMutation(
        Guid orderId,
        Func<Task<OrdersUseCaseResult>> action,
        CancellationToken ct)
        => _ordersUnitOfWork.ExecuteAtomicallyAsync(
            action,
            async result => result is OrdersUseCaseResult.Success
                ? [await _ordersRealtimeNotificationFactory.CreateWorkflowChanged(orderId, ct)]
                : [],
            ct);
}
