using System.Text.Json.Nodes;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class EfOrderCommandStore(
    IOrderWritePort orderWritePort,
    IOrderTransitionPort orderTransitionPort,
    IOrderExceptionDecisionPort orderExceptionDecisionPort,
    IOrderAssignmentPort orderAssignmentPort)
    : IOrderCommandStore
{
    private readonly IOrderWritePort _orderWritePort = orderWritePort;
    private readonly IOrderTransitionPort _orderTransitionPort = orderTransitionPort;
    private readonly IOrderExceptionDecisionPort _orderExceptionDecisionPort = orderExceptionDecisionPort;
    private readonly IOrderAssignmentPort _orderAssignmentPort = orderAssignmentPort;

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
        => _orderWritePort.CreateOrder(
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
        => _orderWritePort.UpdateStageData(orderId, stage, payload, actor, ct);

    public Task<OrdersUseCaseResult> TransitionOrderStatus(
        Guid orderId,
        OrderTransitionAction transitionAction,
        OrdersActorContext actor,
        CancellationToken ct)
        => _orderTransitionPort.TransitionOrderStatus(orderId, transitionAction, actor, ct);

    public Task<OrdersUseCaseResult> DecideException(
        Guid orderId,
        OrderExceptionDecision decision,
        string? reason,
        OrdersActorContext actor,
        CancellationToken ct)
        => _orderExceptionDecisionPort.DecideException(orderId, decision, reason, actor, ct);

    public Task<OrdersUseCaseResult> AssignSubcontractor(
        Guid orderId,
        Guid subcontractorId,
        OrdersActorContext actor,
        CancellationToken ct)
        => _orderAssignmentPort.AssignSubcontractor(orderId, subcontractorId, actor, ct);

    public Task<OrdersUseCaseResult> RevokeSubcontractorAssignment(
        Guid orderId,
        OrdersActorContext actor,
        CancellationToken ct)
        => _orderAssignmentPort.RevokeSubcontractorAssignment(orderId, actor, ct);

    public Task<OrdersUseCaseResult> CompleteCrewBySubcontractor(
        Guid orderId,
        Guid foremanWorkerId,
        IReadOnlyList<Guid>? workerIds,
        OrdersActorContext actor,
        CancellationToken ct)
        => _orderAssignmentPort.CompleteCrewBySubcontractor(orderId, foremanWorkerId, workerIds, actor, ct);
}


