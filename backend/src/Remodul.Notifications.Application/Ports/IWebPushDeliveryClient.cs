using Remodul.Notifications.Application.WebPush;

namespace Remodul.Notifications.Application.Ports;

public interface IWebPushDeliveryClient
{
    Task<WebPushDeliveryResult> SendNotification(
        WebPushDeliveryRequest request,
        CancellationToken cancellationToken);
}
