using Microsoft.EntityFrameworkCore;
using Remodul.Orders.Application.Workflow;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class OrderForemanWorkflowDuringProjectionBuilder(DbContext db)
{
    private static readonly string DuringMediaContext =
        ForemanWorkflowVocabularyWireMapper.ToWire(ForemanMediaContext.During);
    private static readonly string FrontShotKey =
        ForemanWorkflowVocabularyWireMapper.ToWire(ForemanShotKey.Front);
    private static readonly string LeftShotKey =
        ForemanWorkflowVocabularyWireMapper.ToWire(ForemanShotKey.Left);
    private static readonly string RightShotKey =
        ForemanWorkflowVocabularyWireMapper.ToWire(ForemanShotKey.Right);
    private static readonly string BackShotKey =
        ForemanWorkflowVocabularyWireMapper.ToWire(ForemanShotKey.Back);
    private const string PhotosCompletionMode = "photos";
    private const string CancelledWithReasonCompletionMode = "cancelled_with_reason";
    private static readonly string[] ReceiptSlotOrder =
    [
        FrontShotKey,
        LeftShotKey,
        RightShotKey,
        BackShotKey,
        ForemanWorkflowVocabularyWireMapper.ToWire(ForemanShotKey.Nameplate),
    ];

    private readonly DbContext _db = db;

    internal static List<OrderForemanWorkflowDuringObjectResponse> BuildDuringObjects(
        DuringObjectTopologySnapshot topology,
        IReadOnlyList<CompletedForemanMediaProjection> completedMedia,
        IReadOnlyDictionary<Guid, List<OrderForemanWorkflowWarehouseReceiptSlotResponse>> warehouseReceiptSlotsByObjectId)
    {
        if (topology.Objects.Count == 0)
        {
            return [];
        }

        var duringMedia = completedMedia
            .Where(x => string.Equals(x.Context, DuringMediaContext, StringComparison.OrdinalIgnoreCase))
            .ToList();
        var mediaById = duringMedia
            .GroupBy(x => x.MediaId, StringComparer.Ordinal)
            .ToDictionary(group => group.Key, group => group.First(), StringComparer.Ordinal);
        var mediaByClientId = duringMedia
            .Where(x => !string.IsNullOrWhiteSpace(x.ClientMediaId))
            .GroupBy(x => x.ClientMediaId!, StringComparer.Ordinal)
            .ToDictionary(group => group.Key, group => group.First(), StringComparer.Ordinal);
        var extraMediaByObjectId = duringMedia
            .Where(x => !string.IsNullOrWhiteSpace(x.ObjectId) && string.IsNullOrWhiteSpace(x.ShotKey))
            .GroupBy(x => x.ObjectId!, StringComparer.Ordinal)
            .ToDictionary(
                group => group.Key,
                group => group
                    .OrderByDescending(item => item.CompletedAt)
                    .Select(
                        item => new OrderForemanWorkflowDuringExtraPhotoResponse(
                            MediaId: item.MediaId,
                            ClientMediaId: item.ClientMediaId,
                            PreviewUrl: item.PreviewUrl,
                            StoredPath: OrderForemanWorkflowResponsePaths.NormalizeStoredPath(item.StoredPath),
                            CompletedAt: item.CompletedAt.ToString("O")))
                    .ToList(),
                StringComparer.Ordinal);

        return topology.Objects
            .Select(item =>
            {
                var isCancelledWithReason = item.Cancellation is not null;
                var receiptSlots = item.IsClientWarehouse && !item.IsMissingOnStore && !isCancelledWithReason
                    ? item.WarehouseObjectId.HasValue && warehouseReceiptSlotsByObjectId.TryGetValue(item.WarehouseObjectId.Value, out var slots)
                        ? slots
                        : BuildEmptyWarehouseReceiptSlots()
                    : null;
                var completedSlots = receiptSlots?.Count(slot => string.Equals(slot.Status, "complete", StringComparison.Ordinal)) ?? 0;

                return new OrderForemanWorkflowDuringObjectResponse(
                    ObjectId: item.ObjectId,
                    Name: item.Name,
                    CreatedAt: item.CreatedAt.ToString("O"),
                    IsClientWarehouse: item.IsClientWarehouse,
                    IsMissingOnStore: item.IsMissingOnStore,
                    CompletionMode: isCancelledWithReason ? CancelledWithReasonCompletionMode : PhotosCompletionMode,
                    CancellationReason: item.Cancellation?.Reason,
                    CancelledAt: item.Cancellation?.CancelledAt.ToString("O"),
                    CancelledByRole: item.Cancellation?.CancelledByRole,
                    Tag: item.Tag,
                    StatusLabel: item.StatusLabel,
                    Shots: isCancelledWithReason
                        ? BuildEmptyDuringShots()
                        : new OrderForemanWorkflowDuringShotsResponse(
                            Front: BuildDuringShotResponse(item.ObjectId, FrontShotKey, topology.LatestShots, mediaById, mediaByClientId),
                            Left: BuildDuringShotResponse(item.ObjectId, LeftShotKey, topology.LatestShots, mediaById, mediaByClientId),
                            Right: BuildDuringShotResponse(item.ObjectId, RightShotKey, topology.LatestShots, mediaById, mediaByClientId),
                            Back: BuildDuringShotResponse(item.ObjectId, BackShotKey, topology.LatestShots, mediaById, mediaByClientId)),
                    WarehouseReceiptSeries: receiptSlots is null
                        ? null
                        : new OrderForemanWorkflowWarehouseReceiptSeriesResponse(
                            Status: completedSlots == 0 ? "empty" : completedSlots == receiptSlots.Count ? "complete" : "in_progress",
                            CompletedSlots: completedSlots,
                            TotalSlots: receiptSlots.Count),
                    WarehouseReceiptSlots: receiptSlots,
                    ExtraPhotos: isCancelledWithReason
                        ? []
                        : extraMediaByObjectId.TryGetValue(item.ObjectId, out var extraPhotos) ? extraPhotos : [],
                    CreatedByRole: item.CreatedByRole);
            })
            .ToList();
    }

    internal async Task<Dictionary<Guid, List<OrderForemanWorkflowWarehouseReceiptSlotResponse>>> LoadWarehousemanReceiptSlotsByObject(
        Guid orderId,
        CancellationToken ct)
    {
        var savedSlots = await _db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == orderId && x.EventType == "WarehousemanReceiptSlotSaved")
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .Select(x => x.PayloadJson)
            .ToListAsync(ct);

        var latestSlots = savedSlots
            .Select(payload => new
            {
                ObjectId = ForemanWorkflowPayloadJson.TryReadPayloadGuid(payload, "objectId"),
                SlotKey = ForemanWorkflowPayloadJson.TryReadPayloadString(payload, "slotKey"),
                MediaId = ForemanWorkflowPayloadJson.TryReadPayloadString(payload, "mediaId"),
                CompletedAt = ForemanWorkflowPayloadJson.TryReadPayloadString(payload, "completedAt"),
            })
            .Where(item => item.ObjectId.HasValue)
            .Where(item => !string.IsNullOrWhiteSpace(item.SlotKey))
            .GroupBy(item => (item.ObjectId!.Value, item.SlotKey!), new WarehouseReceiptSlotKeyComparer())
            .ToDictionary(group => group.Key, group => group.First());

        return latestSlots
            .GroupBy(item => item.Key.Item1)
            .ToDictionary(
                group => group.Key,
                group =>
                {
                    var slotLookup = group.ToDictionary(item => item.Key.Item2, item => item.Value, StringComparer.OrdinalIgnoreCase);
                    return ReceiptSlotOrder
                        .Select(slotKey =>
                        {
                            if (!slotLookup.TryGetValue(slotKey, out var slot) || string.IsNullOrWhiteSpace(slot.MediaId))
                            {
                                return new OrderForemanWorkflowWarehouseReceiptSlotResponse(
                                    SlotKey: slotKey,
                                    MediaId: null,
                                    PreviewUrl: null,
                                    Status: "empty",
                                    CompletedAt: null);
                            }

                            return new OrderForemanWorkflowWarehouseReceiptSlotResponse(
                                SlotKey: slotKey,
                                MediaId: slot.MediaId,
                                PreviewUrl: $"/api/orders-v2/orders/{orderId}/warehouseman-objects/{group.Key:D}/receipt-slots/{slotKey}/preview",
                                Status: "complete",
                                CompletedAt: slot.CompletedAt);
                        })
                        .ToList();
                },
                EqualityComparer<Guid>.Default);
    }

    internal static OrderForemanWorkflowDuringCompletionResponse BuildDuringCompletion(
        IReadOnlyList<OrderForemanWorkflowDuringObjectResponse> duringObjects,
        OrderForemanWorkflowCroGasResponse croGas)
    {
        if (duringObjects.Count == 0)
        {
            return new OrderForemanWorkflowDuringCompletionResponse(
                CanComplete: false,
                BlockingReason: "Nie mozna zakonczyc demontazu bez obiektow i potwierdzonych ujec.",
                BlockedObjectId: null,
                BlockedShotKey: null);
        }

        foreach (var item in duringObjects)
        {
            if (item.IsMissingOnStore || string.Equals(item.CompletionMode, CancelledWithReasonCompletionMode, StringComparison.Ordinal))
            {
                continue;
            }

            foreach (var (shotKey, shot) in EnumerateRequiredShots(item.Shots))
            {
                if (!string.Equals(shot.Status, "done", StringComparison.Ordinal) || string.IsNullOrWhiteSpace(shot.MediaId))
                {
                    return new OrderForemanWorkflowDuringCompletionResponse(
                        CanComplete: false,
                        BlockingReason: $"Nie mozna zakonczyc demontazu. Obiekt {item.Name} ma niepotwierdzone ujecie {shotKey}.",
                        BlockedObjectId: item.ObjectId,
                        BlockedShotKey: shotKey);
                }
            }
        }

        if (croGas.Required
            && string.Equals(croGas.Status, "pending_measurement", StringComparison.Ordinal))
        {
            return new OrderForemanWorkflowDuringCompletionResponse(
                CanComplete: false,
                BlockingReason: "Nie mozna zakonczyc demontazu bez uzupelnienia gazu do CRO.",
                BlockedObjectId: null,
                BlockedShotKey: null);
        }

        return new OrderForemanWorkflowDuringCompletionResponse(
            CanComplete: true,
            BlockingReason: null,
            BlockedObjectId: null,
            BlockedShotKey: null);
    }

    private static List<OrderForemanWorkflowWarehouseReceiptSlotResponse> BuildEmptyWarehouseReceiptSlots()
        => ReceiptSlotOrder
            .Select(
                slotKey => new OrderForemanWorkflowWarehouseReceiptSlotResponse(
                    SlotKey: slotKey,
                    MediaId: null,
                    PreviewUrl: null,
                    Status: "empty",
                    CompletedAt: null))
            .ToList();

    private static OrderForemanWorkflowDuringShotsResponse BuildEmptyDuringShots()
        => new(
            Front: BuildMissingDuringShotResponse(),
            Left: BuildMissingDuringShotResponse(),
            Right: BuildMissingDuringShotResponse(),
            Back: BuildMissingDuringShotResponse());

    private static OrderForemanWorkflowDuringShotResponse BuildMissingDuringShotResponse()
        => new(
            Status: "missing",
            MediaId: null,
            ClientMediaId: null,
            PreviewUrl: null,
            StoredPath: null,
            CompletedAt: null);

    private static OrderForemanWorkflowDuringShotResponse BuildDuringShotResponse(
        string objectId,
        string shotKey,
        IReadOnlyDictionary<(string ObjectId, string ShotKey), DuringObjectTopologyShot> latestShots,
        IReadOnlyDictionary<string, CompletedForemanMediaProjection> mediaById,
        IReadOnlyDictionary<string, CompletedForemanMediaProjection> mediaByClientId)
    {
        if (!latestShots.TryGetValue((objectId, shotKey), out var shot))
        {
            return BuildMissingDuringShotResponse();
        }

        CompletedForemanMediaProjection? media = null;
        if (!string.IsNullOrWhiteSpace(shot.MediaId) && mediaById.TryGetValue(shot.MediaId, out var mediaByMediaId))
        {
            media = mediaByMediaId;
        }
        else if (!string.IsNullOrWhiteSpace(shot.ClientPhotoId) && mediaByClientId.TryGetValue(shot.ClientPhotoId, out var mediaByPhotoId))
        {
            media = mediaByPhotoId;
        }

        return new OrderForemanWorkflowDuringShotResponse(
            Status: media is null ? "missing" : "done",
            MediaId: media?.MediaId,
            ClientMediaId: media?.ClientMediaId ?? shot.ClientPhotoId,
            PreviewUrl: media?.PreviewUrl,
            StoredPath: OrderForemanWorkflowResponsePaths.NormalizeStoredPath(media?.StoredPath),
            CompletedAt: media?.CompletedAt.ToString("O"));
    }

    private static IEnumerable<(string ShotKey, OrderForemanWorkflowDuringShotResponse Shot)> EnumerateRequiredShots(
        OrderForemanWorkflowDuringShotsResponse shots)
    {
        yield return (FrontShotKey, shots.Front);
        yield return (LeftShotKey, shots.Left);
        yield return (RightShotKey, shots.Right);
        yield return (BackShotKey, shots.Back);
    }
}
