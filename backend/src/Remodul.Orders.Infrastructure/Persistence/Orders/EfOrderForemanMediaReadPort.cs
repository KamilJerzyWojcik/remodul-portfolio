using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Domain.Workflow;
using static Remodul.Orders.Infrastructure.Persistence.ForemanWorkflowPayloadJson;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class EfOrderForemanMediaReadPort(IOrderForemanHistoryStore historyStore)
    : IOrderForemanMediaReadPort
{
    public async Task<IReadOnlyList<ForemanCompletedMediaSnapshot>> LoadActiveCompletedMedia(Guid orderId, CancellationToken ct)
    {
        var archivedPayloads = await historyStore.FindPayloads(orderId, ForemanHistoryEventKind.MediaArchived, ct);
        var archivedLookup = archivedPayloads
            .Select(entry => TryReadPayloadString(entry.PayloadJson, "mediaId"))
            .Where(id => !string.IsNullOrWhiteSpace(id))
            .OfType<string>()
            .ToHashSet(StringComparer.Ordinal);

        var completedPayloads = await historyStore.FindPayloads(orderId, ForemanHistoryEventKind.MediaCompleted, ct);
        var latestTagUpdates = await historyStore.FindPayloads(orderId, ForemanHistoryEventKind.MediaTagsUpdated, ct);
        var latestTagsByMediaId = latestTagUpdates
            .Select(entry => new
            {
                MediaId = TryReadPayloadString(entry.PayloadJson, "mediaId"),
                TagKind = TryReadPayloadString(entry.PayloadJson, "tagKind"),
                TagValue = TryReadPayloadString(entry.PayloadJson, "tagValue"),
                AdditionalTags = TryReadPayloadPhotoTags(entry.PayloadJson),
            })
            .Where(item => !string.IsNullOrWhiteSpace(item.MediaId))
            .GroupBy(item => item.MediaId!, StringComparer.Ordinal)
            .ToDictionary(group => group.Key, group => group.First(), StringComparer.Ordinal);

        return completedPayloads
            .Select(entry =>
            {
                var payload = entry.PayloadJson;
                var mediaId = TryReadPayloadString(payload, "mediaId") ?? string.Empty;
                latestTagsByMediaId.TryGetValue(mediaId, out var latestTags);
                return new ForemanCompletedMediaSnapshot(
                    MediaId: mediaId,
                    Context: TryReadPayloadString(payload, "context") ?? string.Empty,
                    ObjectId: TryReadPayloadString(payload, "objectId"),
                    ShotKey: TryReadPayloadString(payload, "shotKey"),
                    ClientMediaId: TryReadPayloadString(payload, "clientMediaId"),
                    TagKind: latestTags?.TagKind ?? TryReadPayloadString(payload, "tagKind"),
                    TagValue: latestTags?.TagValue ?? TryReadPayloadString(payload, "tagValue"),
                    AdditionalTags: latestTags?.AdditionalTags ?? TryReadPayloadPhotoTags(payload),
                    StoredPath: TryReadPayloadString(payload, "storedPath"),
                    ContentType: TryReadPayloadString(payload, "contentType"),
                    Size: TryReadPayloadLong(payload, "size"),
                    CompletedAt: TryReadPayloadDateTimeOffset(payload, "completedAt") ?? entry.OccurredAt);
            })
            .Where(item => !string.IsNullOrWhiteSpace(item.MediaId) && !archivedLookup.Contains(item.MediaId))
            .ToList();
    }
}
