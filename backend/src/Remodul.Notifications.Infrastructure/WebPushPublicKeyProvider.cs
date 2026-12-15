using Microsoft.Extensions.Options;
using Remodul.Notifications.Application.Ports;

namespace Remodul.Notifications.Infrastructure;

public sealed class WebPushPublicKeyProvider(IOptions<NotificationsWebPushOptions> options) : IWebPushPublicKeyProvider
{
    private readonly IOptions<NotificationsWebPushOptions> _options = options;

    public string? GetPublicKey() => _options.Value.PublicKey;
}
