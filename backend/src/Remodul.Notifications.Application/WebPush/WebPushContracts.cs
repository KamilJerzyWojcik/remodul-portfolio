using Remodul.Notifications.Domain;

namespace Remodul.Notifications.Application.WebPush;

public sealed record WebPushSubscriptionPayload(
    string InstallationId,
    string Endpoint,
    string P256Dh,
    string Auth,
    DateTimeOffset? ExpirationTimeUtc,
    IReadOnlyList<NotificationChannel> Channels,
    Guid? AccountId);

public sealed record WebPushDeliveryRequest(
    string InstallationId,
    string Endpoint,
    string P256Dh,
    string Auth,
    string NotificationId,
    string Title,
    string Body,
    string Url,
    string Tag,
    IReadOnlyDictionary<string, string?> Data);

public sealed record WebPushDeliveryResult(bool IsSuccess, int? StatusCode)
{
    public static WebPushDeliveryResult Success() => new(true, null);
    public static WebPushDeliveryResult Failure(int? statusCode) => new(false, statusCode);
}
