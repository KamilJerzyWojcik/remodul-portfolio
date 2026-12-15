using System.Text.Json.Nodes;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Application.UseCases.StageData;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class OrdersUpdateStageDataCommandHandlerEf(OrderStageDataUpdateUseCase useCase)
{
    private readonly OrderStageDataUpdateUseCase _useCase = useCase;

    public Task<OrdersUseCaseResult> UpdateStageData(
        Guid orderId,
        string stage,
        JsonObject payload,
        OrdersActorContext actor,
        CancellationToken ct)
        => _useCase.UpdateStageData(orderId, stage, payload, actor, ct);
}
