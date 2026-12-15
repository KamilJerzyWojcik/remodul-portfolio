using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class OrdersDownloadGeneratedWorkDocumentationPdfQueryHandlerEf(
    DbContext db,
    IOrderDocumentStorage documentStorage,
    OrdersReadScopeService scopeService)
{
    private readonly DbContext _db = db;
    private readonly IOrderDocumentStorage _documentStorage = documentStorage;
    private readonly OrdersReadScopeService _scopeService = scopeService;

    public async Task<OrdersUseCaseResult> DownloadGeneratedWorkDocumentationPdf(Guid orderId, OrdersActorContext actor, CancellationToken ct)
    {
        var order = await _db.Set<OrderV2OrderEntity>().SingleOrDefaultAsync(x => x.Id == orderId, ct);
        if (order is null)
            return NotFound("ORDER_NOT_FOUND");

        if (!await _scopeService.IsOrderInActorScope(actor, order, ct))
            return TenantScopeViolation(actor, "orders", "download-generated-work-documentation-pdf");

        var metadata = await GetLatestGeneratedWorkDocumentationPdf(order.Id, ct);
        if (metadata is null || string.IsNullOrWhiteSpace(metadata.StoredPath) || !await _documentStorage.Exists(metadata.StoredPath, ct))
            return NotFound("ORDER_WORK_DOCUMENTATION_NOT_FOUND");

        if (!_documentStorage.IsPathWithinRoot(metadata.StoredPath))
            return Conflict("VALIDATION_WORK_DOCUMENTATION_PATH_INVALID");

        var stream = await _documentStorage.OpenRead(metadata.StoredPath, ct);
        if (stream is null)
            return NotFound("ORDER_WORK_DOCUMENTATION_NOT_FOUND");

        return new OrdersUseCaseResult.Success(Results.File(stream, "application/pdf", metadata.FileName));
    }

    private async Task<GeneratedWorkDocumentationPdfRecord?> GetLatestGeneratedWorkDocumentationPdf(Guid orderId, CancellationToken ct)
    {
        var payloads = await _db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == orderId && x.EventType == "GeneratedWorkDocumentationPdfUpdated")
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .Select(x => x.PayloadJson)
            .ToListAsync(ct);

        return payloads
            .Select(OrdersGeneratedWorkDocumentationPdfPayloads.Parse)
            .FirstOrDefault(x => x is not null);
    }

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
}
