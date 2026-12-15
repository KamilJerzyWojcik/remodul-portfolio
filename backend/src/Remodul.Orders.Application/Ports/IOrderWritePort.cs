using System.Text.Json.Nodes;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;

namespace Remodul.Orders.Application.Ports;

public interface IOrderWritePort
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

    Task<OrdersUseCaseResult> ReplaceWarehouseDeliveryObjects(
        Guid orderId,
        IReadOnlyList<OrderWarehouseDeliveryObjectInput> items,
        IReadOnlyList<OrderDisposalObject> disposalItems,
        OrdersActorContext actor,
        CancellationToken ct);
}
