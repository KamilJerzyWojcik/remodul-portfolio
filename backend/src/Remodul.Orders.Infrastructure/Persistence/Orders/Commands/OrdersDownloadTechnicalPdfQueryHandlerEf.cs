using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class OrdersDownloadTechnicalPdfQueryHandlerEf(
    DbContext db,
    IOrderDocumentStorage documentStorage,
    OrdersReadScopeService scopeService)
{
    private readonly DbContext _db = db;
    private readonly IOrderDocumentStorage _documentStorage = documentStorage;
    private readonly OrdersReadScopeService _scopeService = scopeService;

    public async Task<OrdersUseCaseResult> DownloadTechnicalPdf(
        Guid orderId,
        string technology,
        OrdersActorContext actor,
        CancellationToken ct)
    {
        if (!OrdersV2FileStorageRules.TryResolveTechnicalPdfField(technology, out var fieldName, out _))
            return BadRequest("VALIDATION_REQUIRED_FIELD", ("technology", "Supported values: old, new."));

        var order = await _db.Set<OrderV2OrderEntity>().SingleOrDefaultAsync(x => x.Id == orderId, ct);
        if (order is null)
            return NotFound("ORDER_NOT_FOUND");

        if (!await _scopeService.IsOrderInActorScope(actor, order, ct))
            return TenantScopeViolation(actor, "orders", "download-technical-pdf");

        var technicalEntry = await GetLatestHistoryEntry(order.Id, "TechnicalDataUpdated", ct);
        var technicalPayload = OrdersV2PayloadRules.ParsePayload(technicalEntry?.PayloadJson);
        var storedPath = OrdersV2PayloadRules.ReadPayloadString(technicalPayload, fieldName);
        if (string.IsNullOrWhiteSpace(storedPath) || !await _documentStorage.Exists(storedPath, ct))
            return NotFound("ORDER_WORK_DOCUMENTATION_NOT_FOUND");

        if (!_documentStorage.IsPathWithinRoot(storedPath))
            return Conflict("VALIDATION_WORK_DOCUMENTATION_PATH_INVALID");

        var fileName = OrdersV2FileStorageRules.ResolveTechnicalPdfFileName(technicalPayload, fieldName, storedPath);
        var stream = await _documentStorage.OpenRead(storedPath, ct);
        if (stream is null)
            return NotFound("ORDER_WORK_DOCUMENTATION_NOT_FOUND");

        return new OrdersUseCaseResult.Success(Results.File(stream, "application/pdf", fileName));
    }

    private async Task<OrderV2HistoryEntryEntity?> GetLatestHistoryEntry(Guid orderId, string eventType, CancellationToken ct)
        => await _db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == orderId && x.EventType == eventType)
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .FirstOrDefaultAsync(ct);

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

    private static OrdersUseCaseResult Conflict(string code)
        => new OrdersUseCaseResult.Conflict(
            Results.Json(new { code, fieldErrors = Array.Empty<object>() }, statusCode: StatusCodes.Status409Conflict));

    private static OrdersUseCaseResult BadRequest(string code, params (string Field, string Message)[] fieldErrors)
        => new OrdersUseCaseResult.Validation(
            Results.Json(
                new
                {
                    code,
                    fieldErrors = fieldErrors.Select(x => new { field = x.Field, message = x.Message }).ToArray(),
                },
                statusCode: StatusCodes.Status400BadRequest));
}
