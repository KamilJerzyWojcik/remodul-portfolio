namespace Remodul.Notifications.Application.Ports;

public interface IWebPushEndpointPolicy
{
    Task<WebPushEndpointPolicyResult> Validate(string endpoint, CancellationToken cancellationToken);
}

public sealed record WebPushEndpointPolicyResult(
    bool IsAllowed,
    string? NormalizedEndpoint,
    string? ErrorCode)
{
    public static WebPushEndpointPolicyResult Allowed(string normalizedEndpoint)
        => new(true, normalizedEndpoint, null);

    public static WebPushEndpointPolicyResult NotAllowed()
        => new(false, null, WebPushEndpointPolicyErrorCodes.EndpointNotAllowed);
}

public static class WebPushEndpointPolicyErrorCodes
{
    public const string EndpointNotAllowed = "NOTIFICATIONS_PUSH_ENDPOINT_NOT_ALLOWED";
    public const string DispatchEndpointNotAllowed = "ENDPOINT_NOT_ALLOWED";
}
