using System.Text.Json;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class WarehousemanObjectDetailsQueryHandlerEf(
    DbContext db,
    OrdersReadScopeService scopeService,
    WarehousemanTaskStateReader taskStateReader,
    WarehousemanReceiptGateReader receiptGateReader,
    ForemanDuringMediaReader foremanDuringMediaReader)
{
    private static readonly string[] ReceiptSlotOrder = ["front", "left", "right", "back", "nameplate"];
    private static readonly string[] RequiredForemanShotKeys = ["front", "left", "right", "back"];

    private readonly DbContext _db = db;
    private readonly OrdersReadScopeService _scopeService = scopeService;
    private readonly WarehousemanTaskStateReader _taskStateReader = taskStateReader;
    private readonly WarehousemanReceiptGateReader _receiptGateReader = receiptGateReader;
    private readonly ForemanDuringMediaReader _foremanDuringMediaReader = foremanDuringMediaReader;

    public async Task<OrdersUseCaseResult> Get(
        Guid orderId,
        Guid objectId,
        OrdersActorContext actor,
        CancellationToken ct)
    {
        var (order, error) = await LoadOrderInScope(orderId, actor, ct);
        if (error is not null)
            return error;

        var warehouseObject = await _db.Set<OrderV2WarehouseDeliveryObjectEntity>()
            .AsNoTracking()
            .SingleOrDefaultAsync(x => x.OrderId == orderId && x.Id == objectId && x.TransportToWarehouse, ct);
        if (warehouseObject is null)
            return NotFound("ORDER_WAREHOUSE_OBJECT_NOT_FOUND");

        var warehouseReceiptGate = await _receiptGateReader.Load(orderId, objectId, ct);
        if (string.Equals(warehouseReceiptGate.Status, "not_required", StringComparison.Ordinal))
            return NotFound("ORDER_WAREHOUSE_OBJECT_NOT_FOUND");

        var foremanDemolitionPhotos = await LoadForemanDemolitionPhotos(orderId, objectId, ct);
        var foremanReceiptGate = BuildForemanReceiptGate(foremanDemolitionPhotos);
        var warehouseReceiptSlots = await LoadWarehousemanReceiptSlots(orderId, objectId, ct);
        var completedSlots = warehouseReceiptSlots.Count(slot => string.Equals(slot.Status, "complete", StringComparison.Ordinal));
        var warehouseReceiptSeries = new WarehousemanObjectReceiptSeriesResponse(
            Status: completedSlots == 0 ? "empty" : completedSlots == warehouseReceiptSlots.Count ? "complete" : "in_progress",
            CompletedSlots: completedSlots,
            TotalSlots: warehouseReceiptSlots.Count);
        var warehousemanTask = await _taskStateReader.GetTaskSummary(orderId, actor.AccountId, ct);

        var response = new WarehousemanObjectDetailResponse(
            OrderId: order!.Id,
            ObjectId: warehouseObject.Id,
            Name: warehouseObject.Name,
            Tag: warehouseObject.Tag,
            Status: warehouseObject.Status,
            WarehousemanTask: new WarehousemanTaskSummaryResponse(
                warehousemanTask.Status,
                warehousemanTask.CanComplete,
                warehousemanTask.CompletedAt,
                warehousemanTask.CompletedObjects,
                warehousemanTask.TotalObjects),
            ForemanDemolitionPhotos: foremanDemolitionPhotos,
            ForemanReceiptGate: foremanReceiptGate,
            WarehouseReceiptGate: new WarehousemanObjectWarehouseReceiptGateResponse(
                warehouseReceiptGate.Status,
                warehouseReceiptGate.Blockers,
                new WarehousemanObjectForemanRequiredPhotosGateResponse(
                    warehouseReceiptGate.ForemanRequiredPhotos.Completed,
                    warehouseReceiptGate.ForemanRequiredPhotos.Total,
                    warehouseReceiptGate.ForemanRequiredPhotos.MissingShotKeys),
                new WarehousemanObjectK3ApprovalGateResponse(
                    warehouseReceiptGate.K3Approval.Status,
                    warehouseReceiptGate.K3Approval.ConfirmedAt,
                    warehouseReceiptGate.K3Approval.ApprovedByRole)),
            WarehouseReceiptSeries: warehouseReceiptSeries,
            WarehouseReceiptSlots: warehouseReceiptSlots);

        return new OrdersUseCaseResult.Success(Results.Ok(response));
    }

    private async Task<List<WarehousemanObjectPhotoResponse>> LoadForemanDemolitionPhotos(
        Guid orderId,
        Guid objectId,
        CancellationToken ct)
    {
        var photos = await _foremanDuringMediaReader.LoadActivePhotos(orderId, objectId, ct);
        return photos
            .Select(item => new WarehousemanObjectPhotoResponse(
                MediaId: item.MediaId,
                PreviewUrl: item.PreviewUrl,
                ShotKey: item.ShotKey,
                CompletedAt: item.CompletedAt.ToString("O")))
            .ToList();
    }

    private static WarehousemanObjectForemanReceiptGateResponse BuildForemanReceiptGate(
        IReadOnlyCollection<WarehousemanObjectPhotoResponse> foremanDemolitionPhotos)
    {
        var completedShotKeys = foremanDemolitionPhotos
            .Select(photo => photo.ShotKey)
            .Where(shotKey => !string.IsNullOrWhiteSpace(shotKey))
            .Select(shotKey => shotKey!)
            .ToHashSet(StringComparer.OrdinalIgnoreCase);

        var missingShotKeys = RequiredForemanShotKeys
            .Where(shotKey => !completedShotKeys.Contains(shotKey))
            .ToList();

        return new WarehousemanObjectForemanReceiptGateResponse(
            Status: missingShotKeys.Count == 0 ? "ready" : "blocked",
            RequiredShotsCompleted: RequiredForemanShotKeys.Length - missingShotKeys.Count,
            RequiredShotsTotal: RequiredForemanShotKeys.Length,
            MissingShotKeys: missingShotKeys);
    }

    private async Task<List<WarehousemanObjectReceiptSlotResponse>> LoadWarehousemanReceiptSlots(
        Guid orderId,
        Guid objectId,
        CancellationToken ct)
    {
        var savedSlots = await _db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == orderId && x.EventType == "WarehousemanReceiptSlotSaved")
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .Select(x => x.PayloadJson)
            .ToListAsync(ct);

        var latestBySlot = savedSlots
            .Select(payload => new
            {
                Payload = payload,
                ObjectId = TryReadPayloadGuid(payload, "objectId"),
                SlotKey = TryReadPayloadString(payload, "slotKey"),
                MediaId = TryReadPayloadString(payload, "mediaId"),
                CompletedAt = TryReadPayloadString(payload, "completedAt"),
            })
            .Where(item => item.ObjectId == objectId)
            .Where(item => !string.IsNullOrWhiteSpace(item.SlotKey))
            .GroupBy(item => item.SlotKey!, StringComparer.OrdinalIgnoreCase)
            .ToDictionary(group => group.Key, group => group.First(), StringComparer.OrdinalIgnoreCase);

        return ReceiptSlotOrder
            .Select(slotKey =>
            {
                if (!latestBySlot.TryGetValue(slotKey, out var savedSlot) || string.IsNullOrWhiteSpace(savedSlot.MediaId))
                {
                    return new WarehousemanObjectReceiptSlotResponse(
                        SlotKey: slotKey,
                        MediaId: null,
                        PreviewUrl: null,
                        Status: "empty",
                        CompletedAt: null);
                }

                return new WarehousemanObjectReceiptSlotResponse(
                    SlotKey: slotKey,
                    MediaId: savedSlot.MediaId,
                    PreviewUrl: $"/api/orders-v2/orders/{orderId}/warehouseman-objects/{objectId}/receipt-slots/{slotKey}/preview",
                    Status: "complete",
                    CompletedAt: savedSlot.CompletedAt);
            })
            .ToList();
    }

    private async Task<(OrderV2OrderEntity? Order, OrdersUseCaseResult? Error)> LoadOrderInScope(
        Guid orderId,
        OrdersActorContext actor,
        CancellationToken ct)
    {
        var order = await _db.Set<OrderV2OrderEntity>().AsNoTracking().SingleOrDefaultAsync(x => x.Id == orderId, ct);
        if (order is null)
        {
            return (
                null,
                NotFound("ORDER_NOT_FOUND"));
        }

        if (!await _scopeService.IsOrderInActorScope(actor, order, ct))
        {
            return (
                null,
                new OrdersUseCaseResult.TenantScopeViolation(
                    Results.Json(
                        new
                        {
                            code = "TENANT_SCOPE_VIOLATION",
                            fieldErrors = new[]
                            {
                                new { field = "resource", message = "orders" },
                                new { field = "action", message = "read" },
                                new { field = "role", message = actor.RoleWire },
                            },
                        },
                        statusCode: StatusCodes.Status403Forbidden)));
        }

        return (order, null);
    }

    private static OrdersUseCaseResult.NotFound NotFound(string code)
        => new(
            Results.Json(
                new
                {
                    code,
                    fieldErrors = Array.Empty<object>(),
                },
                statusCode: StatusCodes.Status404NotFound));

    private static string? TryReadPayloadString(string? payloadJson, string propertyName)
    {
        if (string.IsNullOrWhiteSpace(payloadJson))
            return null;

        try
        {
            using var document = JsonDocument.Parse(payloadJson);
            if (!document.RootElement.TryGetProperty(propertyName, out var property))
                return null;

            return property.ValueKind == JsonValueKind.String ? property.GetString() : null;
        }
        catch (JsonException)
        {
            return null;
        }
    }

    private static Guid? TryReadPayloadGuid(string? payloadJson, string propertyName)
    {
        var value = TryReadPayloadString(payloadJson, propertyName);
        return Guid.TryParse(value, out var parsed) ? parsed : null;
    }

    private sealed record WarehousemanObjectDetailResponse(
        Guid OrderId,
        Guid ObjectId,
        string Name,
        string Tag,
        string Status,
        WarehousemanTaskSummaryResponse WarehousemanTask,
        List<WarehousemanObjectPhotoResponse> ForemanDemolitionPhotos,
        WarehousemanObjectForemanReceiptGateResponse ForemanReceiptGate,
        WarehousemanObjectWarehouseReceiptGateResponse WarehouseReceiptGate,
        WarehousemanObjectReceiptSeriesResponse WarehouseReceiptSeries,
        List<WarehousemanObjectReceiptSlotResponse> WarehouseReceiptSlots);

    private sealed record WarehousemanObjectForemanReceiptGateResponse(
        string Status,
        int RequiredShotsCompleted,
        int RequiredShotsTotal,
        List<string> MissingShotKeys);

    private sealed record WarehousemanObjectWarehouseReceiptGateResponse(
        string Status,
        List<string> Blockers,
        WarehousemanObjectForemanRequiredPhotosGateResponse ForemanRequiredPhotos,
        WarehousemanObjectK3ApprovalGateResponse K3Approval);

    private sealed record WarehousemanObjectForemanRequiredPhotosGateResponse(
        int Completed,
        int Total,
        List<string> MissingShotKeys);

    private sealed record WarehousemanObjectK3ApprovalGateResponse(
        string Status,
        string? ConfirmedAt,
        string? ApprovedByRole);

    private sealed record WarehousemanObjectPhotoResponse(
        string MediaId,
        string? PreviewUrl,
        string? ShotKey,
        string CompletedAt);

    private sealed record WarehousemanObjectReceiptSeriesResponse(
        string Status,
        int CompletedSlots,
        int TotalSlots);

    private sealed record WarehousemanObjectReceiptSlotResponse(
        string SlotKey,
        string? MediaId,
        string? PreviewUrl,
        string Status,
        string? CompletedAt);
}
