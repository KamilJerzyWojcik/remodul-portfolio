using System.Text.Json.Nodes;
using Microsoft.EntityFrameworkCore;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.Workflow;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class OrderForemanWorkflowCroGasProjectionBuilder(
    DbContext db,
    IOrderForemanHistoryStore foremanHistoryStore)
{
    private static readonly ForemanHistoryEventKind[] CroGasValueEventKinds =
    [
        ForemanHistoryEventKind.DuringCompleted,
        ForemanHistoryEventKind.DuringCroGasSaved,
    ];

    private static readonly ForemanHistoryEventKind[] CroGasClearEventKinds =
    [
        ForemanHistoryEventKind.DuringCroGasCleared,
    ];
    private static readonly string DuringCroMediaContext =
        ForemanWorkflowVocabularyWireMapper.ToWire(ForemanMediaContext.DuringCro);
    private static readonly string NameplateShotKey =
        ForemanWorkflowVocabularyWireMapper.ToWire(ForemanShotKey.Nameplate);
    private static readonly string ScaleWithCylinderShotKey =
        ForemanWorkflowVocabularyWireMapper.ToWire(ForemanShotKey.ScaleWithCylinder);
    private static readonly string DeferredToCoordinatorMode =
        ForemanWorkflowVocabularyWireMapper.ToWire(ForemanCroGasMode.DeferredToCoordinator);
    private static readonly string MeasuredMode =
        ForemanWorkflowVocabularyWireMapper.ToWire(ForemanCroGasMode.Measured);

    private readonly DbContext _db = db;
    private readonly IOrderForemanHistoryStore _foremanHistoryStore = foremanHistoryStore;

    internal async Task<OrderForemanWorkflowCroGasResponse> BuildCroGas(
        Guid orderId,
        IReadOnlyList<CompletedForemanMediaProjection> completedMedia,
        CancellationToken ct)
    {
        var latestCoordinatorDataCollectionEntry = await _db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == orderId && x.EventType == "CoordinatorDataCollectionUpdated")
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .FirstOrDefaultAsync(ct);
        var required = await OrderForemanCroGasRequirementReader.IsCroGasRequired(_db, orderId, ct);

        var fallbackNameplatePhoto = completedMedia.FirstOrDefault(item =>
            string.Equals(item.Context, DuringCroMediaContext, StringComparison.OrdinalIgnoreCase)
            && string.Equals(item.ShotKey, NameplateShotKey, StringComparison.OrdinalIgnoreCase));
        var fallbackScalePhoto = completedMedia.FirstOrDefault(item =>
            string.Equals(item.Context, DuringCroMediaContext, StringComparison.OrdinalIgnoreCase)
            && string.Equals(item.ShotKey, ScaleWithCylinderShotKey, StringComparison.OrdinalIgnoreCase));

        var latestCroGasEntry = await _foremanHistoryStore.FindLatestEventPayload(orderId, CroGasValueEventKinds, ct);
        var latestCroGasClearEntry = await _foremanHistoryStore.FindLatestEventPayload(orderId, CroGasClearEventKinds, ct);
        var croMedia = completedMedia
            .Where(item => string.Equals(item.Context, DuringCroMediaContext, StringComparison.OrdinalIgnoreCase))
            .ToList();
        var croMediaById = croMedia
            .GroupBy(item => item.MediaId, StringComparer.Ordinal)
            .ToDictionary(group => group.Key, group => group.First(), StringComparer.Ordinal);
        var croMediaByClientId = croMedia
            .Where(item => !string.IsNullOrWhiteSpace(item.ClientMediaId))
            .GroupBy(item => item.ClientMediaId!, StringComparer.Ordinal)
            .ToDictionary(group => group.Key, group => group.First(), StringComparer.Ordinal);
        var nameplatePhotoResponse = BuildCroGasPhotoResponse(
            ReadCroGasPhotoPayload(latestCroGasEntry?.EventKind, latestCroGasEntry?.PayloadJson, "nameplate"),
            croMediaById,
            croMediaByClientId,
            fallbackNameplatePhoto);
        var scalePhotoResponse = BuildCroGasPhotoResponse(
            ReadCroGasPhotoPayload(latestCroGasEntry?.EventKind, latestCroGasEntry?.PayloadJson, "scaleWithCylinder"),
            croMediaById,
            croMediaByClientId,
            fallbackScalePhoto);
        var status = required ? "pending_measurement" : "not_required";
        var quantityKg = ReadCroGasQuantityKg(latestCroGasEntry?.EventKind, latestCroGasEntry?.PayloadJson);
        var coordinatorConfirmationEntry = await _db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == orderId && x.EventType == "CoordinatorCroGasConfirmed")
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .FirstOrDefaultAsync(ct);
        var coordinatorConfirmation = OrdersCoordinatorCroGasPayloads.Parse(coordinatorConfirmationEntry?.PayloadJson);
        var latestCroGasStateEntry = GetLatestHistoryEntry(
            ToHistoryEntryMarker(latestCroGasEntry),
            ToHistoryEntryMarker(latestCroGasClearEntry),
            ToHistoryEntryMarker(coordinatorConfirmationEntry));
        var croGasRevision = GetHistoryEntryRevision(GetLatestHistoryEntry(
            ToHistoryEntryMarker(latestCoordinatorDataCollectionEntry),
            latestCroGasStateEntry));
        if (latestCroGasStateEntry?.Id == latestCroGasClearEntry?.Id)
        {
            var clearedMode = ReadCroGasMode(latestCroGasClearEntry?.EventKind, latestCroGasClearEntry?.PayloadJson);
            var clearedStatus = string.Equals(clearedMode, DeferredToCoordinatorMode, StringComparison.OrdinalIgnoreCase)
                ? DeferredToCoordinatorMode
                : required
                    ? "pending_measurement"
                    : "not_required";
            var clearedBlocking = required && string.Equals(clearedStatus, "pending_measurement", StringComparison.Ordinal);
            return new OrderForemanWorkflowCroGasResponse(
                Required: required,
                Status: clearedStatus,
                QuantityKg: null,
                IsBlockingDuringCompletion: clearedBlocking,
                BlockingReason: clearedBlocking ? "Gaz do CRO wymaga uzupelnienia." : null,
                Revision: croGasRevision,
                Authority: "foreman",
                Photos: new OrderForemanWorkflowCroGasPhotosResponse(
                    Nameplate: null,
                    ScaleWithCylinder: null));
        }

        var authority = "foreman";
        if (!required)
        {
            quantityKg = null;
            status = "not_required";
        }
        else
        {
            if (latestCroGasStateEntry?.Id == coordinatorConfirmationEntry?.Id
                && !string.IsNullOrWhiteSpace(coordinatorConfirmation?.QuantityKg))
            {
                if (coordinatorConfirmation?.NameplatePhoto is not null)
                    nameplatePhotoResponse = BuildCoordinatorCroPhoto(orderId, "nameplate", coordinatorConfirmation.NameplatePhoto);
                if (coordinatorConfirmation?.ScaleWithCylinderPhoto is not null)
                    scalePhotoResponse = BuildCoordinatorCroPhoto(orderId, "scaleWithCylinder", coordinatorConfirmation.ScaleWithCylinderPhoto);
                quantityKg = coordinatorConfirmation!.QuantityKg;
                status = "confirmed_by_coordinator";
                authority = "coordinator";
            }
            else
            {
                var mode = ReadCroGasMode(latestCroGasEntry?.EventKind, latestCroGasEntry?.PayloadJson);
                var hasCompleteMeasuredCroGas = !string.IsNullOrWhiteSpace(quantityKg)
                                                 && nameplatePhotoResponse is not null
                                                 && scalePhotoResponse is not null;
                status = string.Equals(mode, DeferredToCoordinatorMode, StringComparison.OrdinalIgnoreCase)
                    ? DeferredToCoordinatorMode
                    : hasCompleteMeasuredCroGas
                        ? MeasuredMode
                        : "pending_measurement";
            }
        }

        var blocking = required && string.Equals(status, "pending_measurement", StringComparison.Ordinal);
        return new OrderForemanWorkflowCroGasResponse(
            Required: required,
            Status: status,
            QuantityKg: string.IsNullOrWhiteSpace(quantityKg) ? null : quantityKg,
            IsBlockingDuringCompletion: blocking,
            BlockingReason: blocking ? "Gaz do CRO wymaga uzupelnienia." : null,
            Revision: croGasRevision,
            Authority: authority,
            Photos: new OrderForemanWorkflowCroGasPhotosResponse(
                Nameplate: nameplatePhotoResponse,
                ScaleWithCylinder: scalePhotoResponse));
    }

    private static OrderForemanWorkflowCroGasPhotoResponse? MapCroPhoto(CompletedForemanMediaProjection? photo)
        => photo is null
            ? null
            : new OrderForemanWorkflowCroGasPhotoResponse(
                MediaId: photo.MediaId,
                ClientMediaId: photo.ClientMediaId,
                PreviewUrl: photo.PreviewUrl,
                StoredPath: OrderForemanWorkflowResponsePaths.NormalizeStoredPath(photo.StoredPath),
                ContentType: photo.ContentType,
                CompletedAt: photo.CompletedAt.ToString("O"));

    private static OrderForemanWorkflowCroGasPhotoResponse? BuildCoordinatorCroPhoto(Guid orderId, string slotKey, CoordinatorCroGasPhotoRecord? photo)
        => photo is null || string.IsNullOrWhiteSpace(photo.StoredPath)
            ? null
            : new OrderForemanWorkflowCroGasPhotoResponse(
                MediaId: photo.StoredPath,
                ClientMediaId: null,
                PreviewUrl: $"/api/orders-v2/orders/{orderId}/work-documentation/cro-gas/{slotKey}/preview",
                StoredPath: OrderForemanWorkflowResponsePaths.NormalizeStoredPath(photo.StoredPath),
                ContentType: photo.ContentType,
                CompletedAt: photo.CompletedAtUtc ?? string.Empty);

    private static string? ReadCroGasMode(ForemanHistoryEventKind? eventKind, string? payloadJson)
    {
        var payload = ReadCroGasPayload(eventKind, payloadJson);
        return OrdersV2PayloadRules.ReadPayloadString(payload, "mode");
    }

    private static HistoryEntryMarker? ToHistoryEntryMarker(OrderV2HistoryEntryEntity? entry)
        => entry is null ? null : new HistoryEntryMarker(entry.Id, entry.OccurredAt);

    private static HistoryEntryMarker? ToHistoryEntryMarker(ForemanHistoryEventPayloadEntry? entry)
        => entry is null ? null : new HistoryEntryMarker(entry.Id, entry.OccurredAt);

    private static bool IsHistoryEntryNewer(HistoryEntryMarker? left, HistoryEntryMarker? right)
    {
        if (left is null)
            return false;

        if (right is null)
            return true;

        return left.OccurredAt >= right.OccurredAt;
    }

    private static HistoryEntryMarker? GetLatestHistoryEntry(params HistoryEntryMarker?[] entries)
    {
        HistoryEntryMarker? latest = null;
        foreach (var entry in entries)
        {
            if (entry is null)
                continue;

            if (latest is null || IsHistoryEntryNewer(entry, latest))
                latest = entry;
        }

        return latest;
    }

    private static long GetHistoryEntryRevision(HistoryEntryMarker? entry)
        => entry?.OccurredAt.ToUnixTimeMilliseconds() ?? 0L;

    private static string? ReadCroGasQuantityKg(ForemanHistoryEventKind? eventKind, string? payloadJson)
    {
        var payload = ReadCroGasPayload(eventKind, payloadJson);
        return OrdersV2PayloadRules.ReadPayloadString(payload, "quantityKg");
    }

    private static JsonObject? ReadCroGasPhotoPayload(ForemanHistoryEventKind? eventKind, string? payloadJson, string propertyName)
    {
        var payload = ReadCroGasPayload(eventKind, payloadJson);
        if (payload is null)
            return null;

        return payload[propertyName] as JsonObject;
    }

    private static JsonObject? ReadCroGasPayload(ForemanHistoryEventKind? eventKind, string? payloadJson)
    {
        var payload = OrdersV2PayloadRules.ParsePayload(payloadJson);
        if (payload is null)
            return null;

        return eventKind is ForemanHistoryEventKind.DuringCroGasSaved or ForemanHistoryEventKind.DuringCroGasCleared
            ? payload
            : payload["croGas"] as JsonObject;
    }

    private static OrderForemanWorkflowCroGasPhotoResponse? BuildCroGasPhotoResponse(
        JsonObject? slotPayload,
        IReadOnlyDictionary<string, CompletedForemanMediaProjection> mediaById,
        IReadOnlyDictionary<string, CompletedForemanMediaProjection> mediaByClientId,
        CompletedForemanMediaProjection? fallbackMedia)
    {
        CompletedForemanMediaProjection? media = null;
        var mediaId = OrdersV2PayloadRules.ReadPayloadString(slotPayload, "mediaId");
        var clientPhotoId = OrdersV2PayloadRules.ReadPayloadString(slotPayload, "clientPhotoId");

        if (!string.IsNullOrWhiteSpace(mediaId) && mediaById.TryGetValue(mediaId, out var mediaByMediaId))
        {
            media = mediaByMediaId;
        }
        else if (!string.IsNullOrWhiteSpace(clientPhotoId) && mediaByClientId.TryGetValue(clientPhotoId, out var mediaByPhotoId))
        {
            media = mediaByPhotoId;
        }
        else
        {
            media = fallbackMedia;
        }

        if (media is not null)
            return MapCroPhoto(media);

        if (string.IsNullOrWhiteSpace(mediaId) && string.IsNullOrWhiteSpace(clientPhotoId))
            return null;

        return new OrderForemanWorkflowCroGasPhotoResponse(
            MediaId: mediaId,
            ClientMediaId: string.IsNullOrWhiteSpace(clientPhotoId) ? null : clientPhotoId,
            PreviewUrl: null,
            StoredPath: null,
            ContentType: null,
            CompletedAt: string.Empty);
    }

    private sealed record HistoryEntryMarker(Guid Id, DateTimeOffset OccurredAt);
}
