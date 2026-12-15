using System.Text.Json;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class WarehousemanReceiptQueryHandlerEf(
    DbContext db,
    IOrderDocumentStorage documentStorage,
    OrdersReadScopeService scopeService)
{
    private static readonly HashSet<string> AllowedSlotKeys = new(StringComparer.OrdinalIgnoreCase)
    {
        "front",
        "left",
        "right",
        "back",
        "nameplate",
    };

    private readonly DbContext _db = db;
    private readonly IOrderDocumentStorage _documentStorage = documentStorage;
    private readonly OrdersReadScopeService _scopeService = scopeService;

    public async Task<OrdersUseCaseResult> DownloadReceiptSlotPreview(
        Guid orderId,
        Guid objectId,
        string slotKey,
        OrdersActorContext actor,
        CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(slotKey) || !AllowedSlotKeys.Contains(slotKey))
            return NotFound("WAREHOUSEMAN_RECEIPT_SLOT_NOT_FOUND");

        var order = await _db.Set<OrderV2OrderEntity>().SingleOrDefaultAsync(x => x.Id == orderId, ct);
        if (order is null)
            return NotFound("ORDER_NOT_FOUND");

        if (actor.Role is not (OrdersRole.Magazynier or OrdersRole.Koordynator))
            return PermissionDenied(actor, "orders", "warehouseman-receipt-preview");

        if (!await _scopeService.IsOrderInActorScope(actor, order, ct))
            return TenantScopeViolation(actor, "orders", "warehouseman-receipt-preview");

        var warehouseObject = await _db.Set<OrderV2WarehouseDeliveryObjectEntity>()
            .AsNoTracking()
            .SingleOrDefaultAsync(x => x.OrderId == orderId && x.Id == objectId && x.TransportToWarehouse, ct);
        if (warehouseObject is null)
            return NotFound("ORDER_WAREHOUSE_OBJECT_NOT_FOUND");

        var payloads = await _db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == orderId && x.EventType == "WarehousemanReceiptSlotSaved")
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .Select(x => x.PayloadJson)
            .ToListAsync(ct);
        var payloadJson = payloads.FirstOrDefault(
            payload =>
                TryReadPayloadGuid(payload, "objectId") == objectId
                && string.Equals(TryReadPayloadString(payload, "slotKey"), slotKey, StringComparison.OrdinalIgnoreCase));
        if (payloadJson is null)
            return NotFound("WAREHOUSEMAN_RECEIPT_SLOT_NOT_FOUND");

        var storedPath = TryReadPayloadString(payloadJson, "storedPath");
        if (string.IsNullOrWhiteSpace(storedPath) || !_documentStorage.IsPathWithinRoot(storedPath))
            return NotFound("WAREHOUSEMAN_RECEIPT_SLOT_NOT_FOUND");

        var stream = await _documentStorage.OpenRead(storedPath, ct);
        if (stream is null)
            return NotFound("WAREHOUSEMAN_RECEIPT_SLOT_NOT_FOUND");

        var contentType = TryReadPayloadString(payloadJson, "contentType");
        return new OrdersUseCaseResult.Success(Results.File(stream, contentType ?? "application/octet-stream"));
    }

    private static OrdersUseCaseResult PermissionDenied(OrdersActorContext actor, string resource, string action)
        => new OrdersUseCaseResult.Forbidden(
            Results.Json(
                new
                {
                    code = "PERMISSION_DENIED",
                    fieldErrors = new[]
                    {
                        new { field = "resource", message = resource },
                        new { field = "action", message = action },
                        new { field = "role", message = actor.RoleWire },
                    },
                },
                statusCode: StatusCodes.Status403Forbidden));

    private static OrdersUseCaseResult TenantScopeViolation(OrdersActorContext actor, string resource, string action)
        => new OrdersUseCaseResult.TenantScopeViolation(
            Results.Json(
                new
                {
                    code = "TENANT_SCOPE_VIOLATION",
                    fieldErrors = new[]
                    {
                        new { field = "resource", message = resource },
                        new { field = "action", message = action },
                        new { field = "role", message = actor.RoleWire },
                    },
                },
                statusCode: StatusCodes.Status403Forbidden));

    private static OrdersUseCaseResult NotFound(string code)
        => new OrdersUseCaseResult.NotFound(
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
}
