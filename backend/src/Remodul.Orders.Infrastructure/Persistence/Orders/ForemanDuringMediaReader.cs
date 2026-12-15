using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.Workflow;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class ForemanDuringMediaReader(
    DuringObjectIdentityReader identityReader,
    IOrderForemanHistoryStore foremanHistoryStore)
{
    private readonly DuringObjectIdentityReader _identityReader = identityReader;
    private readonly IOrderForemanHistoryStore _foremanHistoryStore = foremanHistoryStore;
    private static readonly string DuringMediaContext =
        ForemanWorkflowVocabularyWireMapper.ToWire(ForemanMediaContext.During);

    public async Task<IReadOnlyList<ForemanDuringMediaSnapshot>> LoadActivePhotos(
        Guid orderId,
        Guid warehouseObjectId,
        CancellationToken ct)
    {
        var identity = await _identityReader.LoadByWarehouseObjectId(orderId, warehouseObjectId, ct);
        if (identity is null)
            return [];

        return await LoadActivePhotos(orderId, identity, ct);
    }

    public async Task<IReadOnlyList<ForemanDuringMediaSnapshot>> LoadActivePhotos(
        Guid orderId,
        DuringObjectIdentitySnapshot identity,
        CancellationToken ct)
    {
        var aliases = identity.Aliases.ToHashSet(StringComparer.Ordinal);
        if (aliases.Count == 0)
            return [];

        var archivedPayloads = await _foremanHistoryStore.FindPayloads(orderId, ForemanHistoryEventKind.MediaArchived, ct);
        var archivedLookup = archivedPayloads
            .Select(entry => ReadPayloadString(entry.PayloadJson, "mediaId"))
            .Where(id => !string.IsNullOrWhiteSpace(id))
            .ToHashSet(StringComparer.Ordinal);

        var completedEntries = await _foremanHistoryStore.FindPayloads(orderId, ForemanHistoryEventKind.MediaCompleted, ct);

        return completedEntries
            .Select(item =>
            {
                var payload = OrdersV2PayloadRules.ParsePayload(item.PayloadJson);
                return new
                {
                    MediaId = ReadPayloadString(payload, "mediaId"),
                    Context = ReadPayloadString(payload, "context"),
                    ObjectId = ReadPayloadString(payload, "objectId"),
                    ShotKey = ReadPayloadString(payload, "shotKey"),
                    CompletedAt = ReadPayloadDateTimeOffset(payload, "completedAt") ?? item.OccurredAt,
                };
            })
            .Where(item => aliases.Contains(item.ObjectId ?? string.Empty))
            .Where(item => string.Equals(item.Context, DuringMediaContext, StringComparison.Ordinal))
            .Where(item => !string.IsNullOrWhiteSpace(item.MediaId) && !archivedLookup.Contains(item.MediaId!))
            .GroupBy(item => item.MediaId!, StringComparer.Ordinal)
            .Select(group => group.First())
            .OrderBy(item => item.CompletedAt)
            .ThenBy(item => item.MediaId, StringComparer.Ordinal)
            .Select(item => new ForemanDuringMediaSnapshot(
                MediaId: item.MediaId!,
                ShotKey: string.IsNullOrWhiteSpace(item.ShotKey) ? null : item.ShotKey,
                CompletedAt: item.CompletedAt,
                PreviewUrl: $"/api/orders-v2/orders/{orderId}/foreman-media/{item.MediaId}/preview"))
            .ToList();
    }

    private static string? ReadPayloadString(string? payloadJson, string key)
    {
        var payload = OrdersV2PayloadRules.ParsePayload(payloadJson);
        return ReadPayloadString(payload, key);
    }

    private static string? ReadPayloadString(System.Text.Json.Nodes.JsonObject? payload, string key)
    {
        var value = OrdersV2PayloadRules.ReadPayloadString(payload, key);
        return string.IsNullOrWhiteSpace(value) ? null : value.Trim();
    }

    private static DateTimeOffset? ReadPayloadDateTimeOffset(System.Text.Json.Nodes.JsonObject? payload, string key)
    {
        var value = ReadPayloadString(payload, key);
        return DateTimeOffset.TryParse(value, out var parsed) ? parsed : null;
    }
}

public sealed record ForemanDuringMediaSnapshot(
    string MediaId,
    string? ShotKey,
    DateTimeOffset CompletedAt,
    string PreviewUrl);
