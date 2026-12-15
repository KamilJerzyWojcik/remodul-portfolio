using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Lib.Net.Http.WebPush;
using Lib.Net.Http.WebPush.Authentication;
using Microsoft.Extensions.Logging;
using Remodul.Notifications.Application.Ports;
using Remodul.Notifications.Application.WebPush;

namespace Remodul.Notifications.Infrastructure;

public sealed class LibNetWebPushDeliveryClient : IWebPushDeliveryClient
{
    private readonly NotificationsWebPushOptions _options;
    private readonly IWebPushEndpointPolicy _endpointPolicy;
    private readonly ILogger<LibNetWebPushDeliveryClient> _logger;
    private readonly PushServiceClient _pushServiceClient;

    public LibNetWebPushDeliveryClient(
        NotificationsWebPushOptions options,
        IHttpClientFactory httpClientFactory,
        IWebPushEndpointPolicy endpointPolicy,
        ILogger<LibNetWebPushDeliveryClient> logger)
    {
        _options = options;
        _endpointPolicy = endpointPolicy;
        _logger = logger;
        _pushServiceClient = new PushServiceClient(httpClientFactory.CreateClient("notifications-web-push"));
    }

    public async Task<WebPushDeliveryResult> SendNotification(
        WebPushDeliveryRequest request,
        CancellationToken cancellationToken)
    {
        if (!_options.IsConfigured)
        {
            throw new InvalidOperationException("Web Push is not configured.");
        }

        var endpointValidation = await _endpointPolicy.Validate(request.Endpoint, cancellationToken);
        if (!endpointValidation.IsAllowed)
        {
            _logger.LogWarning(
                "Web Push delivery blocked by endpoint policy for installation {InstallationId} endpointHash {EndpointHash}.",
                request.InstallationId,
                HashEndpoint(request.Endpoint));
            throw new InvalidOperationException(WebPushEndpointPolicyErrorCodes.DispatchEndpointNotAllowed);
        }

        var payloadBody = new Dictionary<string, object?>
        {
            ["title"] = request.Title,
            ["body"] = request.Body,
            ["url"] = request.Url,
            ["tag"] = request.Tag,
        };

        foreach (var (key, value) in request.Data)
        {
            payloadBody.TryAdd(key, value);
        }

        var payload = JsonSerializer.Serialize(payloadBody);

        var subscription = new PushSubscription
        {
            Endpoint = request.Endpoint,
        };
        subscription.SetKey(PushEncryptionKeyName.P256DH, request.P256Dh);
        subscription.SetKey(PushEncryptionKeyName.Auth, request.Auth);

        var authentication = new VapidAuthentication(_options.PublicKey!, _options.PrivateKey!)
        {
            Subject = _options.Subject!,
        };

        try
        {
            await _pushServiceClient.RequestPushMessageDeliveryAsync(
                subscription,
                new PushMessage(payload),
                authentication,
                cancellationToken);

            return WebPushDeliveryResult.Success();
        }
        catch (PushServiceClientException exception)
        {
            return WebPushDeliveryResult.Failure((int)exception.StatusCode);
        }
    }

    private static string HashEndpoint(string endpoint)
    {
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(endpoint));
        return Convert.ToHexString(bytes)[..12];
    }
}
