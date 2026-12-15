using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.Documents;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Application.UseCases.WorkDocumentation;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class OrdersGetGeneratedWorkDocumentationPdfQueryHandlerEf(
    DbContext db,
    OrdersReadScopeService scopeService,
    OrderWorkDocumentationSnapshotService workDocumentationSnapshotService)
{
    private readonly DbContext _db = db;
    private readonly OrdersReadScopeService _scopeService = scopeService;
    private readonly OrderWorkDocumentationSnapshotService _workDocumentationSnapshotService = workDocumentationSnapshotService;

    public async Task<OrdersUseCaseResult> GetGeneratedWorkDocumentationPdf(Guid orderId, OrdersActorContext actor, CancellationToken ct)
    {
        var order = await _db.Set<OrderV2OrderEntity>().SingleOrDefaultAsync(x => x.Id == orderId, ct);
        if (order is null)
            return NotFound("ORDER_NOT_FOUND");

        if (!await _scopeService.IsOrderInActorScope(actor, order, ct))
            return TenantScopeViolation(actor, "orders", "read-generated-work-documentation-pdf");

        var metadata = await GetLatestGeneratedWorkDocumentationPdf(order.Id, ct);
        if (metadata is null)
            return NotFound("ORDER_WORK_DOCUMENTATION_NOT_FOUND");

        var snapshot = await _workDocumentationSnapshotService.Build(order.Id, ct);
        if (snapshot is null)
            return NotFound("ORDER_NOT_FOUND");

        var isStale = !string.Equals(snapshot.Fingerprint, metadata.SourceFingerprint, StringComparison.Ordinal);
        var response = new GeneratedWorkDocumentationPdfResponse(
            FileName: metadata.FileName,
            GeneratedAtUtc: metadata.GeneratedAtUtc,
            GeneratedByUserId: metadata.GeneratedByUserId,
            SourceFingerprint: metadata.SourceFingerprint,
            IsDraft: metadata.IsDraft,
            IsStale: isStale,
            Status: isStale ? "stale" : metadata.IsDraft ? "draft" : "current");

        return new OrdersUseCaseResult.Success(Results.Ok(response));
    }

    private async Task<GeneratedWorkDocumentationPdfRecord?> GetLatestGeneratedWorkDocumentationPdf(Guid orderId, CancellationToken ct)
    {
        var payloads = await _db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == orderId && x.EventType == WorkDocumentationVocabulary.ToWire(WorkDocumentationEventKind.GeneratedPdfUpdated))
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
}
