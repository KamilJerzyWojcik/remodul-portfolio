using System.Text.Json.Nodes;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Application.Ports;

public interface IOrderCommandStore
{
    Task<OrdersUseCaseResult> CreateOrder(
        string orderType,
        Guid executorCompanyId,
        Guid partnerId,
        string location,
        string sapNumber,
        string executionDate,
        bool? exceptionMode,
        string? exceptionJustification,
        OrdersActorContext actor,
        CancellationToken ct);

    Task<OrdersUseCaseResult> UpdateStageData(
        Guid orderId,
        string stage,
        JsonObject payload,
        OrdersActorContext actor,
        CancellationToken ct);

    Task<OrdersUseCaseResult> TransitionOrderStatus(
        Guid orderId,
        OrderTransitionAction transitionAction,
        OrdersActorContext actor,
        CancellationToken ct);

    Task<OrdersUseCaseResult> DecideException(
        Guid orderId,
        OrderExceptionDecision decision,
        string? reason,
        OrdersActorContext actor,
        CancellationToken ct);

    Task<OrdersUseCaseResult> AssignSubcontractor(
        Guid orderId,
        Guid subcontractorId,
        OrdersActorContext actor,
        CancellationToken ct);

    Task<OrdersUseCaseResult> RevokeSubcontractorAssignment(
        Guid orderId,
        OrdersActorContext actor,
        CancellationToken ct);

    Task<OrdersUseCaseResult> CompleteCrewBySubcontractor(
        Guid orderId,
        Guid foremanWorkerId,
        IReadOnlyList<Guid>? workerIds,
        OrdersActorContext actor,
        CancellationToken ct);
}
