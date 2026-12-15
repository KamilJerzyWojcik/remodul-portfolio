using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class OrdersDownloadCoordinatorCroGasPhotoQueryHandlerEf(
    DbContext db,
    IOrderDocumentStorage documentStorage,
    OrdersReadScopeService scopeService)
{
    private const string NameplateSlotKey = "nameplate";
    private const string ScaleWithCylinderSlotKey = "scaleWithCylinder";

    private readonly DbContext _db = db;
    private readonly IOrderDocumentStorage _documentStorage = documentStorage;
    private readonly OrdersReadScopeService _scopeService = scopeService;

    public async Task<OrdersUseCaseResult> DownloadCoordinatorCroGasPhoto(
        Guid orderId,
        string slotKey,
        OrdersActorContext actor,
        CancellationToken ct)
    {
        if (!IsAllowedSlotKey(slotKey))
            return NotFound("ORDER_CRO_GAS_PHOTO_NOT_FOUND");

        var order = await _db.Set<OrderV2OrderEntity>().SingleOrDefaultAsync(x => x.Id == orderId, ct);
        if (order is null)
            return NotFound("ORDER_NOT_FOUND");

        if (!await _scopeService.IsOrderInActorScope(actor, order, ct))
            return TenantScopeViolation(actor, "orders", "download-coordinator-cro-gas-photo");

        var confirmation = await GetLatestCoordinatorCroGasConfirmation(order.Id, ct);
        var photo = string.Equals(slotKey, NameplateSlotKey, StringComparison.Ordinal)
            ? confirmation?.NameplatePhoto
            : confirmation?.ScaleWithCylinderPhoto;
        if (photo is null || string.IsNullOrWhiteSpace(photo.StoredPath))
            return NotFound("ORDER_CRO_GAS_PHOTO_NOT_FOUND");

        if (!_documentStorage.IsPathWithinRoot(photo.StoredPath))
            return NotFound("ORDER_CRO_GAS_PHOTO_NOT_FOUND");

        var stream = await _documentStorage.OpenRead(photo.StoredPath, ct);
        if (stream is null)
            return NotFound("ORDER_CRO_GAS_PHOTO_NOT_FOUND");

        return new OrdersUseCaseResult.Success(
            Results.File(stream, photo.ContentType ?? "application/octet-stream"));
    }

    private async Task<CoordinatorCroGasRecord?> GetLatestCoordinatorCroGasConfirmation(Guid orderId, CancellationToken ct)
    {
        var payloadJson = await _db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == orderId && x.EventType == "CoordinatorCroGasConfirmed")
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .Select(x => x.PayloadJson)
            .FirstOrDefaultAsync(ct);

        return OrdersCoordinatorCroGasPayloads.Parse(payloadJson);
    }

    private static bool IsAllowedSlotKey(string slotKey)
        => string.Equals(slotKey, NameplateSlotKey, StringComparison.Ordinal)
            || string.Equals(slotKey, ScaleWithCylinderSlotKey, StringComparison.Ordinal);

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
            Results.Json(new { code, fieldErrors = Array.Empty<object>() }, statusCode: StatusCodes.Status404NotFound));
}
