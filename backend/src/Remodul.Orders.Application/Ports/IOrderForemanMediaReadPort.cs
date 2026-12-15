using Remodul.Orders.Application.UseCases.OrdersCore;

namespace Remodul.Orders.Application.Ports;

public interface IOrderForemanMediaReadPort
{
    Task<IReadOnlyList<ForemanCompletedMediaSnapshot>> LoadActiveCompletedMedia(Guid orderId, CancellationToken ct);
}

public sealed record ForemanCompletedMediaSnapshot(
    string MediaId,
    string Context,
    string? ObjectId,
    string? ShotKey,
    string? ClientMediaId,
    string? TagKind,
    string? TagValue,
    IReadOnlyList<ForemanPhotoTagDto> AdditionalTags,
    string? StoredPath,
    string? ContentType,
    long? Size,
    DateTimeOffset CompletedAt);
