using System.Text.Json;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.Workflow;
using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class OrderForemanWorkflowMediaProjectionBuilder(IOrderForemanHistoryStore foremanHistoryStore)
{
    private readonly IOrderForemanHistoryStore _foremanHistoryStore = foremanHistoryStore;
    private static readonly string BeforeMediaContext =
        ForemanWorkflowVocabularyWireMapper.ToWire(ForemanMediaContext.Before);
    private static readonly string DuringMediaContext =
        ForemanWorkflowVocabularyWireMapper.ToWire(ForemanMediaContext.During);
    private static readonly string AfterMediaContext =
        ForemanWorkflowVocabularyWireMapper.ToWire(ForemanMediaContext.After);
    private static readonly string IssueTowarMediaContext =
        ForemanWorkflowVocabularyWireMapper.ToWire(ForemanMediaContext.IssueTowar);
    private static readonly string IssueScopeMediaContext =
        ForemanWorkflowVocabularyWireMapper.ToWire(ForemanMediaContext.IssueScope);

    internal async Task<List<CompletedForemanMediaProjection>> LoadCompletedMedia(Guid orderId, CancellationToken ct)
    {
        var archivedPayloads = await _foremanHistoryStore.FindPayloads(orderId, ForemanHistoryEventKind.MediaArchived, ct);
        var archivedLookup = archivedPayloads
            .Select(entry => ForemanWorkflowPayloadJson.TryReadPayloadString(entry.PayloadJson, "mediaId"))
            .Where(id => !string.IsNullOrWhiteSpace(id))
            .ToHashSet(StringComparer.Ordinal);

        var completedMedia = await _foremanHistoryStore.FindPayloads(orderId, ForemanHistoryEventKind.MediaCompleted, ct);
        var latestTagUpdates = await _foremanHistoryStore.FindPayloads(orderId, ForemanHistoryEventKind.MediaTagsUpdated, ct);
        var latestTagsByMediaId = latestTagUpdates
            .Select(
                entry => new
                {
                    MediaId = ForemanWorkflowPayloadJson.TryReadPayloadString(entry.PayloadJson, "mediaId"),
                    TagKind = ForemanWorkflowPayloadJson.TryReadPayloadString(entry.PayloadJson, "tagKind"),
                    TagValue = ForemanWorkflowPayloadJson.TryReadPayloadString(entry.PayloadJson, "tagValue"),
                    AdditionalTags = TryReadPayloadPhotoTags(entry.PayloadJson, "additionalTags"),
                })
            .Where(item => !string.IsNullOrWhiteSpace(item.MediaId))
            .GroupBy(item => item.MediaId!, StringComparer.Ordinal)
            .ToDictionary(group => group.Key, group => group.First(), StringComparer.Ordinal);

        var items = completedMedia
            .Select(
                entry => new
                {
                    Entry = entry,
                    MediaId = ForemanWorkflowPayloadJson.TryReadPayloadString(entry.PayloadJson, "mediaId") ?? string.Empty,
                    Context = ForemanWorkflowPayloadJson.TryReadPayloadString(entry.PayloadJson, "context") ?? string.Empty,
                    ObjectId = ForemanWorkflowPayloadJson.TryReadPayloadString(entry.PayloadJson, "objectId"),
                    ShotKey = ForemanWorkflowPayloadJson.TryReadPayloadString(entry.PayloadJson, "shotKey"),
                    ClientMediaId = ForemanWorkflowPayloadJson.TryReadPayloadString(entry.PayloadJson, "clientMediaId"),
                    TagKind = ForemanWorkflowPayloadJson.TryReadPayloadString(entry.PayloadJson, "tagKind"),
                    TagValue = ForemanWorkflowPayloadJson.TryReadPayloadString(entry.PayloadJson, "tagValue"),
                    AdditionalTags = TryReadPayloadPhotoTags(entry.PayloadJson, "additionalTags"),
                    StoredPath = ForemanWorkflowPayloadJson.TryReadPayloadString(entry.PayloadJson, "storedPath"),
                    ContentType = ForemanWorkflowPayloadJson.TryReadPayloadString(entry.PayloadJson, "contentType"),
                    Size = ForemanWorkflowPayloadJson.TryReadPayloadLong(entry.PayloadJson, "size"),
                    CreatedAt = ForemanWorkflowPayloadJson.TryReadPayloadDateTimeOffset(entry.PayloadJson, "createdAt"),
                })
            .Where(x => !string.IsNullOrWhiteSpace(x.MediaId) && !archivedLookup.Contains(x.MediaId))
            .ToList();

        return items
            .Select(
                x => new CompletedForemanMediaProjection(
                    MediaId: x.MediaId,
                    Context: x.Context,
                    ObjectId: x.ObjectId,
                    ShotKey: x.ShotKey,
                    ClientMediaId: x.ClientMediaId,
                    TagKind: latestTagsByMediaId.TryGetValue(x.MediaId, out var latestTags) ? latestTags.TagKind : x.TagKind,
                    TagValue: latestTagsByMediaId.TryGetValue(x.MediaId, out latestTags) ? latestTags.TagValue : x.TagValue,
                    AdditionalTags: latestTagsByMediaId.TryGetValue(x.MediaId, out latestTags) ? latestTags.AdditionalTags : x.AdditionalTags,
                    StoredPath: OrderForemanWorkflowResponsePaths.NormalizeStoredPath(x.StoredPath),
                    PreviewUrl: $"/api/orders-v2/orders/{orderId}/foreman-media/{x.MediaId}/preview",
                    ContentType: x.ContentType,
                    Size: x.Size,
                    CompletedAt: x.CreatedAt ?? x.Entry.OccurredAt))
            .ToList();
    }

    internal static List<OrderForemanWorkflowStepPhotoResponse> BuildStepPhotos(
        IReadOnlyList<CompletedForemanMediaProjection> completedMedia,
        string context)
        => completedMedia
            .Where(item => string.Equals(item.Context, context, StringComparison.OrdinalIgnoreCase))
            .OrderBy(item => item.CompletedAt)
            .ThenBy(item => item.MediaId, StringComparer.Ordinal)
            .Select(
                item => new OrderForemanWorkflowStepPhotoResponse(
                    MediaId: item.MediaId,
                    Context: item.Context,
                    ClientMediaId: item.ClientMediaId,
                    TagKind: item.TagKind,
                    TagValue: item.TagValue,
                    AdditionalTags: item.AdditionalTags,
                    StoredPath: item.StoredPath,
                    PreviewUrl: item.PreviewUrl,
                    ContentType: item.ContentType,
                    Size: item.Size,
                    CompletedAt: item.CompletedAt.ToString("O")))
            .ToList();

    internal static OrderForemanBeforeDraftResponse? BuildBeforeDraft(
        OrderForemanWorkflowState workflowState,
        IReadOnlyList<OrderForemanBeforeAttemptResponse> beforeAttempts,
        IReadOnlyList<OrderForemanWorkflowStepPhotoResponse> beforePhotos)
    {
        if (workflowState.BeforeStatus != ForemanWorkflowStepStatus.InProgress)
        {
            return null;
        }

        if (beforeAttempts.Count == 0)
        {
            return new OrderForemanBeforeDraftResponse(
                Status: "initial_draft",
                BaseAttemptNumber: null,
                AttemptNumber: 1,
                Photos: beforePhotos.ToList());
        }

        var latestAttempt = beforeAttempts[0];
        if (!string.Equals(latestAttempt.Status, "rejected", StringComparison.Ordinal))
        {
            return null;
        }

        return new OrderForemanBeforeDraftResponse(
            Status: "rejected_resubmission",
            BaseAttemptNumber: latestAttempt.AttemptNumber,
            AttemptNumber: latestAttempt.AttemptNumber + 1,
            Photos: beforePhotos.ToList());
    }

    internal static OrderForemanAfterDraftResponse? BuildAfterDraft(
        IReadOnlyList<OrderForemanAfterAttemptResponse> afterAttempts,
        IReadOnlyList<OrderForemanWorkflowStepPhotoResponse> afterPhotos)
    {
        if (afterPhotos.Count == 0)
        {
            return null;
        }

        if (afterAttempts.Count == 0)
        {
            return new OrderForemanAfterDraftResponse(
                Status: "initial_draft",
                BaseAttemptNumber: null,
                Photos: afterPhotos.ToList());
        }

        var latestAttempt = afterAttempts[0];
        if (!string.Equals(latestAttempt.Status, "rejected", StringComparison.Ordinal))
        {
            return null;
        }

        return new OrderForemanAfterDraftResponse(
            Status: "rejected_resubmission",
            BaseAttemptNumber: latestAttempt.AttemptNumber,
            Photos: afterPhotos.ToList());
    }

    internal static OrderForemanWorkflowMediaSummaryResponse BuildMediaSummary(
        IReadOnlyList<CompletedForemanMediaProjection> completedMedia)
    {
        var latest = completedMedia
            .Take(20)
            .Select(
                x => new OrderForemanWorkflowMediaItemResponse(
                    MediaId: x.MediaId,
                    Context: x.Context,
                    ObjectId: x.ObjectId,
                    ShotKey: x.ShotKey,
                    ClientMediaId: x.ClientMediaId,
                    TagKind: x.TagKind,
                    TagValue: x.TagValue,
                    AdditionalTags: x.AdditionalTags,
                    StoredPath: x.StoredPath,
                    PreviewUrl: x.PreviewUrl,
                    ContentType: x.ContentType,
                    Size: x.Size,
                    CompletedAt: x.CompletedAt.ToString("O")))
            .ToList();

        return new OrderForemanWorkflowMediaSummaryResponse(
            Total: completedMedia.Count,
            Before: completedMedia.Count(x => string.Equals(x.Context, BeforeMediaContext, StringComparison.OrdinalIgnoreCase)),
            During: completedMedia.Count(x => string.Equals(x.Context, DuringMediaContext, StringComparison.OrdinalIgnoreCase)),
            After: completedMedia.Count(x => string.Equals(x.Context, AfterMediaContext, StringComparison.OrdinalIgnoreCase)),
            IssueTowar: completedMedia.Count(x => string.Equals(x.Context, IssueTowarMediaContext, StringComparison.OrdinalIgnoreCase)),
            IssueScope: completedMedia.Count(x => string.Equals(x.Context, IssueScopeMediaContext, StringComparison.OrdinalIgnoreCase)),
            Latest: latest);
    }

    private static List<OrderForemanWorkflowPhotoTagResponse> TryReadPayloadPhotoTags(string? payloadJson, string propertyName)
    {
        if (string.IsNullOrWhiteSpace(payloadJson))
            return [];

        try
        {
            using var document = JsonDocument.Parse(payloadJson);
            if (!document.RootElement.TryGetProperty(propertyName, out var property) || property.ValueKind != JsonValueKind.Array)
                return [];

            return property.EnumerateArray()
                .Select(item =>
                {
                    var kind = item.TryGetProperty("Kind", out var pascalKind)
                        ? pascalKind.GetString()
                        : item.TryGetProperty("kind", out var camelKind)
                            ? camelKind.GetString()
                            : null;
                    var value = item.TryGetProperty("Value", out var pascalValue)
                        ? pascalValue.GetString()
                        : item.TryGetProperty("value", out var camelValue)
                            ? camelValue.GetString()
                            : null;

                    return string.IsNullOrWhiteSpace(kind) || string.IsNullOrWhiteSpace(value)
                        ? null
                        : new OrderForemanWorkflowPhotoTagResponse(kind!, value!);
                })
                .Where(item => item is not null)
                .Cast<OrderForemanWorkflowPhotoTagResponse>()
                .ToList();
        }
        catch (JsonException)
        {
            return [];
        }
    }
}
