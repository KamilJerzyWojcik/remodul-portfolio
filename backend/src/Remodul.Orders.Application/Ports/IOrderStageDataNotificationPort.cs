using Remodul.Orders.Application.UseCases.StageData;

namespace Remodul.Orders.Application.Ports;

public interface IOrderStageDataNotificationPort
{
    Task Notify(OrderStageDataNotificationIntent intent, CancellationToken ct);
}
