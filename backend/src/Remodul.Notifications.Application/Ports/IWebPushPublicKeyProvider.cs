namespace Remodul.Notifications.Application.Ports;

public interface IWebPushPublicKeyProvider
{
    string? GetPublicKey();
}
