using System.Text.Json.Nodes;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.Workflow;
using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Infrastructure.Persistence;

internal static class BeforeAttemptHistoryBuilder
{
    private static readonly ForemanHistoryEventKind[] MediaEventKinds =
    [
        ForemanHistoryEventKind.MediaCompleted,
        ForemanHistoryEventKind.MediaTagsUpdated,
        ForemanHistoryEventKind.MediaArchived,
    ];

    private static readonly ForemanHistoryEventKind[] SubmitEventKinds =
    [
        ForemanHistoryEventKind.BeforeSubmitted,
    ];

    private static readonly ForemanHistoryEventKind[] DecisionEventKinds =
    [
        ForemanHistoryEventKind.BeforePartnerDecided,
    ];
    private static readonly string BeforeMediaContext =
        ForemanWorkflowVocabularyWireMapper.ToWire(ForemanMediaContext.Before);
    private static readonly string PendingApprovalState =
        OrderForemanWorkflowWireMapper.ToWire(ForemanApprovalState.Pending);

    internal static async Task<List<BeforeAttemptHistoryItem>> Build(
        IOrderForemanHistoryStore historyStore,
        Guid orderId,
        CancellationToken ct)
    {
        var mediaEntries = await historyStore.FindEventPayloads(orderId, MediaEventKinds, ct);
        var submitEntries = await historyStore.FindEventPayloads(orderId, SubmitEventKinds, ct);
        var decisionEntries = await historyStore.FindEventPayloads(orderId, DecisionEventKinds, ct);

        if (submitEntries.Count == 0)
        {
            return [];
        }

        var activeBeforeMedia = new Dictionary<string, MutableBeforeMediaState>(StringComparer.Ordinal);
        var mediaIndex = 0;
        var attempts = new List<BeforeAttemptHistoryItem>(submitEntries.Count);

        for (var index = 0; index < submitEntries.Count; index++)
        {
            var submit = submitEntries[index];
            while (mediaIndex < mediaEntries.Count && Compare(mediaEntries[mediaIndex], submit) <= 0)
            {
                ApplyMediaHistoryEntry(mediaEntries[mediaIndex], activeBeforeMedia, orderId);
                mediaIndex++;
            }

            var submitPayload = OrdersV2PayloadRules.ParsePayload(submit.PayloadJson);
            var snapshotPhotos = ReadSnapshotPhotos(submitPayload, orderId);
            if (snapshotPhotos.Count == 0)
            {
                var snapshotIds = OrdersV2PayloadRules.ReadPayloadStringList(submitPayload, "activeClientMediaIds");
                snapshotPhotos = ResolveSnapshotPhotos(snapshotIds, activeBeforeMedia);
            }

            var nextSubmit = index + 1 < submitEntries.Count ? submitEntries[index + 1] : null;
            var decision = decisionEntries.FirstOrDefault(entry =>
                Compare(entry, submit) > 0
                && (nextSubmit is null || Compare(entry, nextSubmit) < 0));
            var decisionPayload = OrdersV2PayloadRules.ParsePayload(decision?.PayloadJson);
            var status = decision is null
                ? PendingApprovalState
                : NormalizeDecisionStatus(OrdersV2PayloadRules.ReadPayloadString(decisionPayload, "decision"));
            var decisionNote = NormalizeOptionalString(OrdersV2PayloadRules.ReadPayloadString(decisionPayload, "note"));

            attempts.Add(new BeforeAttemptHistoryItem(
                AttemptNumber: index + 1,
                Status: status,
                SubmittedAt: submit.OccurredAt,
                DecidedAt: decision?.OccurredAt,
                DecidedByRole: decision?.ActorRole,
                DecisionNote: decisionNote,
                Photos: snapshotPhotos));
        }

        return attempts
            .OrderByDescending(item => item.AttemptNumber)
            .ToList();
    }

    private static void ApplyMediaHistoryEntry(
        ForemanHistoryEventPayloadEntry entry,
        IDictionary<string, MutableBeforeMediaState> activeBeforeMedia,
        Guid orderId)
    {
        if (entry.EventKind == ForemanHistoryEventKind.MediaCompleted)
        {
            var payload = OrdersV2PayloadRules.ParsePayload(entry.PayloadJson);
            var mediaId = OrdersV2PayloadRules.ReadPayloadString(payload, "mediaId");
            var context = OrdersV2PayloadRules.ReadPayloadString(payload, "context");
            if (string.IsNullOrWhiteSpace(mediaId) || !string.Equals(context, BeforeMediaContext, StringComparison.OrdinalIgnoreCase))
            {
                return;
            }

            activeBeforeMedia[mediaId] = new MutableBeforeMediaState(
                MediaId: mediaId,
                ClientMediaId: NormalizeOptionalString(OrdersV2PayloadRules.ReadPayloadString(payload, "clientMediaId")),
                TagKind: NormalizeOptionalString(OrdersV2PayloadRules.ReadPayloadString(payload, "tagKind")),
                TagValue: NormalizeOptionalString(OrdersV2PayloadRules.ReadPayloadString(payload, "tagValue")),
                AdditionalTags: TryReadPayloadPhotoTags(entry.PayloadJson),
                StoredPath: NormalizeStoredPathForResponse(OrdersV2PayloadRules.ReadPayloadString(payload, "storedPath")),
                PreviewUrl: $"/api/orders-v2/orders/{orderId}/foreman-media/{mediaId}/preview",
                ContentType: NormalizeOptionalString(OrdersV2PayloadRules.ReadPayloadString(payload, "contentType")),
                Size: TryReadPayloadLong(entry.PayloadJson, "size"),
                CompletedAt: TryReadPayloadDateTimeOffset(entry.PayloadJson, "completedAt") ?? entry.OccurredAt);
            return;
        }

        if (entry.EventKind == ForemanHistoryEventKind.MediaTagsUpdated)
        {
            var payload = OrdersV2PayloadRules.ParsePayload(entry.PayloadJson);
            var mediaId = OrdersV2PayloadRules.ReadPayloadString(payload, "mediaId");
            if (string.IsNullOrWhiteSpace(mediaId) || !activeBeforeMedia.TryGetValue(mediaId, out var current))
            {
                return;
            }

            activeBeforeMedia[mediaId] = current with
            {
                TagKind = NormalizeOptionalString(OrdersV2PayloadRules.ReadPayloadString(payload, "tagKind")),
                TagValue = NormalizeOptionalString(OrdersV2PayloadRules.ReadPayloadString(payload, "tagValue")),
                AdditionalTags = TryReadPayloadPhotoTags(entry.PayloadJson),
            };
            return;
        }

        if (entry.EventKind == ForemanHistoryEventKind.MediaArchived)
        {
            var payload = OrdersV2PayloadRules.ParsePayload(entry.PayloadJson);
            var mediaId = OrdersV2PayloadRules.ReadPayloadString(payload, "mediaId");
            if (string.IsNullOrWhiteSpace(mediaId))
            {
                return;
            }

            activeBeforeMedia.Remove(mediaId);
        }
    }

    private static int Compare(ForemanHistoryEventPayloadEntry left, ForemanHistoryEventPayloadEntry right)
    {
        var occurredAtComparison = left.OccurredAt.CompareTo(right.OccurredAt);
        return occurredAtComparison != 0 ? occurredAtComparison : left.Id.CompareTo(right.Id);
    }

    private static List<BeforeAttemptPhotoItem> ReadSnapshotPhotos(JsonObject? payload, Guid orderId)
    {
        if (payload is null || !payload.TryGetPropertyValue("snapshotPhotos", out var node) || node is not JsonArray array)
        {
            return [];
        }

        var snapshot = new List<(int Ordinal, BeforeAttemptPhotoItem Photo)>();
        foreach (var item in array)
        {
            if (item is not JsonObject photoNode)
            {
                continue;
            }

            var mediaId = OrdersV2PayloadRules.ReadPayloadString(photoNode, "mediaId");
            if (string.IsNullOrWhiteSpace(mediaId))
            {
                continue;
            }

            snapshot.Add((
                Ordinal: TryReadJsonInt(photoNode, "ordinal") ?? snapshot.Count,
                Photo: new BeforeAttemptPhotoItem(
                    MediaId: mediaId,
                    ClientMediaId: NormalizeOptionalString(OrdersV2PayloadRules.ReadPayloadString(photoNode, "clientMediaId")),
                    TagKind: NormalizeOptionalString(OrdersV2PayloadRules.ReadPayloadString(photoNode, "tagKind")),
                    TagValue: NormalizeOptionalString(OrdersV2PayloadRules.ReadPayloadString(photoNode, "tagValue")),
                    AdditionalTags: TryReadPayloadPhotoTags(photoNode),
                    StoredPath: NormalizeStoredPathForResponse(OrdersV2PayloadRules.ReadPayloadString(photoNode, "storedPath")),
                    PreviewUrl: $"/api/orders-v2/orders/{orderId}/foreman-media/{mediaId}/preview",
                    ContentType: NormalizeOptionalString(OrdersV2PayloadRules.ReadPayloadString(photoNode, "contentType")),
                    Size: TryReadJsonLong(photoNode, "size"),
                    CompletedAt: TryReadJsonDateTimeOffset(photoNode, "completedAt") ?? DateTimeOffset.MinValue)));
        }

        return snapshot
            .OrderBy(item => item.Ordinal)
            .Select(item => item.Photo)
            .ToList();
    }

    private static List<BeforeAttemptPhotoItem> ResolveSnapshotPhotos(
        IReadOnlyList<string> snapshotIds,
        IReadOnlyDictionary<string, MutableBeforeMediaState> activeBeforeMedia)
    {
        var mediaByClientId = activeBeforeMedia.Values
            .Where(item => !string.IsNullOrWhiteSpace(item.ClientMediaId))
            .ToDictionary(item => item.ClientMediaId!, item => item, StringComparer.Ordinal);
        var resolved = new List<BeforeAttemptPhotoItem>(snapshotIds.Count);
        var seen = new HashSet<string>(StringComparer.Ordinal);
        foreach (var snapshotId in snapshotIds)
        {
            if (string.IsNullOrWhiteSpace(snapshotId))
            {
                continue;
            }

            if (!mediaByClientId.TryGetValue(snapshotId, out var photo) && !activeBeforeMedia.TryGetValue(snapshotId, out photo))
            {
                continue;
            }

            if (!seen.Add(photo.MediaId))
            {
                continue;
            }

            resolved.Add(photo.ToImmutable());
        }

        return resolved;
    }

    private static int? TryReadJsonInt(JsonObject payload, string propertyName)
    {
        if (!payload.TryGetPropertyValue(propertyName, out var node) || node is null)
        {
            return null;
        }

        return node switch
        {
            JsonValue value when value.TryGetValue<int>(out var parsedInt) => parsedInt,
            JsonValue value when value.TryGetValue<long>(out var parsedLong) && parsedLong is <= int.MaxValue and >= int.MinValue => (int)parsedLong,
            JsonValue value when value.TryGetValue<string>(out var parsedText) && int.TryParse(parsedText, out var parsedFromText) => parsedFromText,
            _ => null,
        };
    }

    private static long? TryReadJsonLong(JsonObject payload, string propertyName)
    {
        if (!payload.TryGetPropertyValue(propertyName, out var node) || node is null)
        {
            return null;
        }

        return node switch
        {
            JsonValue value when value.TryGetValue<long>(out var parsedLong) => parsedLong,
            JsonValue value when value.TryGetValue<int>(out var parsedInt) => parsedInt,
            JsonValue value when value.TryGetValue<string>(out var parsedText) && long.TryParse(parsedText, out var parsedFromText) => parsedFromText,
            _ => null,
        };
    }

    private static DateTimeOffset? TryReadJsonDateTimeOffset(JsonObject payload, string propertyName)
    {
        var value = OrdersV2PayloadRules.ReadPayloadString(payload, propertyName);
        return DateTimeOffset.TryParse(value, out var parsed) ? parsed : null;
    }

    private static string NormalizeDecisionStatus(string decision)
        => ForemanWorkflowVocabularyWireMapper.TryParseDecision(decision, out var parsed)
            ? ForemanWorkflowVocabularyWireMapper.ToWire(parsed)
            : ForemanWorkflowVocabularyWireMapper.ToWire(ForemanDecision.Rejected);

    private static string? NormalizeOptionalString(string value)
        => string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    private static string? NormalizeStoredPathForResponse(string? storedPath)
        => string.IsNullOrWhiteSpace(storedPath) ? null : storedPath.Replace('\\', '/');

    private static DateTimeOffset? TryReadPayloadDateTimeOffset(string? payloadJson, string propertyName)
    {
        var payload = OrdersV2PayloadRules.ParsePayload(payloadJson);
        var value = OrdersV2PayloadRules.ReadPayloadString(payload, propertyName);
        return DateTimeOffset.TryParse(value, out var parsed) ? parsed : null;
    }

    private static long? TryReadPayloadLong(string? payloadJson, string propertyName)
    {
        var payload = OrdersV2PayloadRules.ParsePayload(payloadJson);
        if (payload is null || !payload.TryGetPropertyValue(propertyName, out var node) || node is null)
        {
            return null;
        }

        return node switch
        {
            JsonValue value when value.TryGetValue<long>(out var parsedLong) => parsedLong,
            JsonValue value when value.TryGetValue<int>(out var parsedInt) => parsedInt,
            JsonValue value when value.TryGetValue<string>(out var parsedText) && long.TryParse(parsedText, out var parsedFromText) => parsedFromText,
            _ => null,
        };
    }

    private static List<BeforeAttemptPhotoTagItem> TryReadPayloadPhotoTags(string? payloadJson)
    {
        var payload = OrdersV2PayloadRules.ParsePayload(payloadJson);
        return payload is null ? [] : TryReadPayloadPhotoTags(payload);
    }

    private static List<BeforeAttemptPhotoTagItem> TryReadPayloadPhotoTags(JsonObject payload)
    {
        if (!payload.TryGetPropertyValue("additionalTags", out var node) || node is not JsonArray array)
        {
            return [];
        }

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

    private sealed record MutableBeforeMediaState(
        string MediaId,
        string? ClientMediaId,
        string? TagKind,
        string? TagValue,
        List<BeforeAttemptPhotoTagItem> AdditionalTags,
        string? StoredPath,
        string? PreviewUrl,
        string? ContentType,
        long? Size,
        DateTimeOffset CompletedAt)
    {
        internal BeforeAttemptPhotoItem ToImmutable()
            => new(
                MediaId: MediaId,
                ClientMediaId: ClientMediaId,
                TagKind: TagKind,
                TagValue: TagValue,
                AdditionalTags: [.. AdditionalTags],
                StoredPath: StoredPath,
                PreviewUrl: PreviewUrl,
                ContentType: ContentType,
                Size: Size,
                CompletedAt: CompletedAt);
    }
}

internal sealed record BeforeAttemptHistoryItem(
    int AttemptNumber,
    string Status,
    DateTimeOffset SubmittedAt,
    DateTimeOffset? DecidedAt,
    string? DecidedByRole,
    string? DecisionNote,
    List<BeforeAttemptPhotoItem> Photos);

internal sealed record BeforeAttemptPhotoItem(
    string MediaId,
    string? ClientMediaId,
    string? TagKind,
    string? TagValue,
    List<BeforeAttemptPhotoTagItem> AdditionalTags,
    string? StoredPath,
    string? PreviewUrl,
    string? ContentType,
    long? Size,
    DateTimeOffset CompletedAt);

internal sealed record BeforeAttemptPhotoTagItem(
    string Kind,
    string Value);
