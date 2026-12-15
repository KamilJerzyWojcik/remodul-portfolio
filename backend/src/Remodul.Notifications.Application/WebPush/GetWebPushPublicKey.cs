using Remodul.Notifications.Application.Ports;

namespace Remodul.Notifications.Application.WebPush;

public sealed class GetWebPushPublicKey(IWebPushPublicKeyProvider publicKeyProvider)
{
    private readonly IWebPushPublicKeyProvider _publicKeyProvider = publicKeyProvider;

    public string? Handle() => _publicKeyProvider.GetPublicKey();
}
