using System.Text.Json.Nodes;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.Workflow;
using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class PartnerOrderViewPhotoProjectionBuilder(IOrderForemanHistoryStore foremanHistoryStore)
{
    private readonly IOrderForemanHistoryStore _foremanHistoryStore = foremanHistoryStore;

    public async Task<List<PartnerBeforePhotoResponse>> LoadBeforePhotos(Guid orderId, CancellationToken ct)
    {
        var tagEntries = await _foremanHistoryStore.FindPayloads(orderId, ForemanHistoryEventKind.MediaTagsUpdated, ct);
        var archivedPayloads = await _foremanHistoryStore.FindPayloads(orderId, ForemanHistoryEventKind.MediaArchived, ct);
        var archivedLookup = archivedPayloads
            .Select(entry => TryReadPayloadString(entry.PayloadJson, "mediaId"))
            .Where(id => !string.IsNullOrWhiteSpace(id))
            .ToHashSet(StringComparer.Ordinal);
        var latestTagsByMediaId = tagEntries
            .Select(entry => new
            {
                MediaId = TryReadPayloadString(entry.PayloadJson, "mediaId"),
                TagValue = TryReadPayloadString(entry.PayloadJson, "tagValue"),
                AdditionalTags = TryReadPayloadPhotoTags(entry.PayloadJson),
            })
            .Where(item => !string.IsNullOrWhiteSpace(item.MediaId))
            .GroupBy(item => item.MediaId!, StringComparer.Ordinal)
            .ToDictionary(group => group.Key, group => group.First(), StringComparer.Ordinal);

        var photos = await _foremanHistoryStore.FindPayloads(orderId, ForemanHistoryEventKind.MediaCompleted, ct);

        return photos
            .Select(item => new
            {
                MediaId = TryReadPayloadString(item.PayloadJson, "mediaId"),
                Context = TryReadPayloadString(item.PayloadJson, "context"),
                CompletedAt = TryReadPayloadDateTimeOffset(item.PayloadJson, "completedAt") ?? item.OccurredAt,
                TagValue = TryReadPayloadString(item.PayloadJson, "tagValue"),
                AdditionalTags = TryReadPayloadPhotoTags(item.PayloadJson),
            })
            .Where(item => string.Equals(item.Context, ForemanWorkflowVocabularyWireMapper.ToWire(ForemanMediaContext.Before), StringComparison.Ordinal))
            .Where(item => !string.IsNullOrWhiteSpace(item.MediaId) && !archivedLookup.Contains(item.MediaId!))
            .GroupBy(item => item.MediaId!, StringComparer.Ordinal)
            .Select(group => group.First())
            .OrderBy(item => item.CompletedAt)
            .Select(item =>
            {
                latestTagsByMediaId.TryGetValue(item.MediaId!, out var latestTags);
                return new PartnerBeforePhotoResponse(
                    MediaId: item.MediaId!,
                    PreviewUrl: $"/api/orders-v2/orders/{orderId}/foreman-media/{item.MediaId}/preview",
                    CompletedAt: item.CompletedAt.ToString("O"),
                    PrimaryTag: NormalizeOptionalString(latestTags?.TagValue ?? item.TagValue),
                    AdditionalTags: (latestTags?.AdditionalTags ?? item.AdditionalTags)
                        .Select(tag => new PartnerPhotoTagResponse(tag.Kind, tag.Value))
                        .ToList());
            })
            .ToList();
    }

    public async Task<List<PartnerAfterPhotoResponse>> LoadAfterPhotos(Guid orderId, CancellationToken ct)
    {
        var photos = await _foremanHistoryStore.FindPayloads(orderId, ForemanHistoryEventKind.MediaCompleted, ct);
        var archivedPayloads = await _foremanHistoryStore.FindPayloads(orderId, ForemanHistoryEventKind.MediaArchived, ct);
        var archivedLookup = archivedPayloads
            .Select(entry => TryReadPayloadString(entry.PayloadJson, "mediaId"))
            .Where(id => !string.IsNullOrWhiteSpace(id))
            .ToHashSet(StringComparer.Ordinal);

        return photos
            .Select(item => new
            {
                MediaId = TryReadPayloadString(item.PayloadJson, "mediaId"),
                Context = TryReadPayloadString(item.PayloadJson, "context"),
                CompletedAt = TryReadPayloadDateTimeOffset(item.PayloadJson, "completedAt") ?? item.OccurredAt,
            })
            .Where(item => string.Equals(item.Context, ForemanWorkflowVocabularyWireMapper.ToWire(ForemanMediaContext.After), StringComparison.Ordinal))
            .Where(item => !string.IsNullOrWhiteSpace(item.MediaId) && !archivedLookup.Contains(item.MediaId!))
            .GroupBy(item => item.MediaId!, StringComparer.Ordinal)
            .Select(group => group.First())
            .OrderBy(item => item.CompletedAt)
            .Select(item => new PartnerAfterPhotoResponse(
                MediaId: item.MediaId!,
                PreviewUrl: $"/api/orders-v2/orders/{orderId}/foreman-media/{item.MediaId}/preview",
                CompletedAt: item.CompletedAt.ToString("O")))
            .ToList();
    }

    public async Task<List<PartnerBeforeAttemptResponse>> BuildBeforeAttempts(Guid orderId, CancellationToken ct)
        => (await BeforeAttemptHistoryBuilder.Build(_foremanHistoryStore, orderId, ct))
            .Select(item => new PartnerBeforeAttemptResponse(
                AttemptNumber: item.AttemptNumber,
                Status: item.Status,
                SubmittedAt: item.SubmittedAt.ToString("O"),
                DecidedAt: item.DecidedAt?.ToString("O"),
                DecidedByRole: item.DecidedByRole,
                DecisionNote: item.DecisionNote,
                Photos: item.Photos
                    .OrderBy(photo => photo.CompletedAt)
                    .ThenBy(photo => photo.MediaId, StringComparer.Ordinal)
                    .Select(photo => new PartnerBeforePhotoResponse(
                        MediaId: photo.MediaId,
                        PreviewUrl: photo.PreviewUrl,
                        CompletedAt: photo.CompletedAt.ToString("O"),
                        PrimaryTag: NormalizeOptionalString(photo.TagValue),
                        AdditionalTags: photo.AdditionalTags
                            .Select(tag => new PartnerPhotoTagResponse(tag.Kind, tag.Value))
                            .ToList()))
                    .ToList()))
            .ToList();

    public async Task<List<PartnerAfterAttemptResponse>> BuildAfterAttempts(Guid orderId, CancellationToken ct)
        => (await AfterAttemptHistoryBuilder.Build(_foremanHistoryStore, orderId, ct))
            .Select(item => new PartnerAfterAttemptResponse(
                AttemptNumber: item.AttemptNumber,
                Status: item.Status,
                SubmittedAt: item.SubmittedAt.ToString("O"),
                DecidedAt: item.DecidedAt?.ToString("O"),
                DecidedByRole: item.DecidedByRole,
                DecisionNote: item.DecisionNote,
                Photos: item.Photos
                    .OrderBy(photo => photo.CompletedAt)
                    .ThenBy(photo => photo.MediaId, StringComparer.Ordinal)
                    .Select(photo => new PartnerAfterPhotoResponse(
                        MediaId: photo.MediaId,
                        PreviewUrl: photo.PreviewUrl,
                        CompletedAt: photo.CompletedAt.ToString("O")))
                    .ToList()))
            .ToList();

    private static string? NormalizeOptionalString(string? value)
        => string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    private static string? TryReadPayloadString(string? payloadJson, string propertyName)
    {
        var payload = OrdersV2PayloadRules.ParsePayload(payloadJson);
        return OrdersV2PayloadRules.ReadPayloadString(payload, propertyName);
    }

    private static DateTimeOffset? TryReadPayloadDateTimeOffset(string? payloadJson, string propertyName)
    {
        var value = TryReadPayloadString(payloadJson, propertyName);
        return DateTimeOffset.TryParse(value, out var parsed) ? parsed : null;
    }

    private static List<BeforeAttemptPhotoTagItem> TryReadPayloadPhotoTags(string? payloadJson)
    {
        var payload = OrdersV2PayloadRules.ParsePayload(payloadJson);
        if (payload is null || !payload.TryGetPropertyValue("additionalTags", out var node) || node is not JsonArray array)
            return [];

        return array
            .Select(item => item as JsonObject)
            .Where(item => item is not null)
            .Select(item => new BeforeAttemptPhotoTagItem(
                Kind: OrdersV2PayloadRules.ReadPayloadString(item, "kind") is { Length: > 0 } kind
                    ? kind
                    : OrdersV2PayloadRules.ReadPayloadString(item, "Kind"),
                Value: OrdersV2PayloadRules.ReadPayloadString(item, "value") is { Length: > 0 } value
                    ? value
                    : OrdersV2PayloadRules.ReadPayloadString(item, "Value")))
            .Where(item => !string.IsNullOrWhiteSpace(item.Kind) && !string.IsNullOrWhiteSpace(item.Value))
            .ToList();
    }
}
