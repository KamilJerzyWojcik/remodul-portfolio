using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;

namespace Remodul.Orders.Application.Ports;

public interface IOrderForemanWorkflowReadPort
{
    Task<OrdersUseCaseResult> GetForemanWorkflow(
        Guid orderId,
        OrdersActorContext actor,
        CancellationToken ct);

    Task<OrdersUseCaseResult> GetForemanWorkflowStatus(
        Guid orderId,
        OrdersActorContext actor,
        CancellationToken ct);

    Task<OrdersUseCaseResult> DownloadForemanMediaPreview(
        Guid orderId,
        string mediaId,
        OrdersActorContext actor,
        CancellationToken ct);
}
