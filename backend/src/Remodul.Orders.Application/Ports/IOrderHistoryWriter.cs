using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Application.Ports;

public interface IOrderHistoryWriter
{
    Task Append(
        Guid orderId,
        OrdersActorContext actor,
        OrdersHistoryEventType eventType,
        object? payload,
        CancellationToken ct);
}
