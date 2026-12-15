using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class WarehousemanPwaTasksQueryHandlerEf(
    DbContext db,
    OrdersReadScopeService scopeService,
    WarehousemanTaskStateReader taskStateReader,
    WarehousemanReceiptGateReader receiptGateReader)
{
    private readonly DbContext _db = db;
    private readonly OrdersReadScopeService _scopeService = scopeService;
    private readonly WarehousemanTaskStateReader _taskStateReader = taskStateReader;
    private readonly WarehousemanReceiptGateReader _receiptGateReader = receiptGateReader;

    public async Task<OrdersUseCaseResult> List(OrdersActorContext actor, CancellationToken ct)
    {
        if (actor.Role != OrdersRole.Magazynier)
            return PermissionDenied();

        var orders = await (await _scopeService.BuildScopedOrdersQuery(actor, ct))
            .OrderBy(order => order.ExecutionDate)
            .ThenBy(order => order.OrderNumber)
            .Select(order => new WarehousemanPwaTaskListRow(
                order.Id,
                order.OrderNumber,
                order.ExecutionDate,
                order.Location))
            .ToListAsync(ct);

        var response = new List<WarehousemanPwaTaskListItemResponse>(orders.Count);
        foreach (var order in orders)
        {
            var task = await _taskStateReader.GetTaskSummary(order.OrderId, actor.AccountId, ct);
            if (string.Equals(task.Status, "not_required", StringComparison.Ordinal))
                continue;

            var readiness = await BuildReceiptReadiness(order.OrderId, ct);
            response.Add(new WarehousemanPwaTaskListItemResponse(
                order.OrderId,
                order.OrderNumber,
                order.ExecutionDate.ToString("yyyy-MM-dd"),
                order.Location ?? string.Empty,
                new WarehousemanPwaTaskSummaryResponse(
                    task.Status,
                    task.CanComplete,
                    task.CompletedAt,
                    task.CompletedObjects,
                    task.TotalObjects),
                readiness));
        }

        return new OrdersUseCaseResult.Success(Results.Ok(response));
    }

    public async Task<OrdersUseCaseResult> Get(Guid orderId, OrdersActorContext actor, CancellationToken ct)
    {
        if (actor.Role != OrdersRole.Magazynier)
            return PermissionDenied();

        var order = await _db.Set<OrderV2OrderEntity>()
            .AsNoTracking()
            .SingleOrDefaultAsync(x => x.Id == orderId, ct);
        if (order is null)
            return NotFound();

        if (!await _scopeService.IsOrderInActorScope(actor, order, ct))
            return ScopeViolation();

        var task = await _taskStateReader.GetTaskSummary(orderId, actor.AccountId, ct);
        var receiptSeriesStatuses = await _taskStateReader.GetReceiptSeriesStatuses(orderId, ct);
        var receiptRequiredObjectIds = receiptSeriesStatuses.Keys.ToHashSet();
        var objectRows = await _db.Set<OrderV2WarehouseDeliveryObjectEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == orderId && x.TransportToWarehouse)
            .OrderBy(x => x.Sequence)
            .ThenBy(x => x.CreatedAt)
            .Select(x => new WarehousemanPwaObjectListRow(
                x.Id,
                x.Name,
                x.Tag,
                x.Status))
            .ToListAsync(ct);
        objectRows = objectRows
            .Where(item => receiptRequiredObjectIds.Contains(item.ObjectId))
            .ToList();
        var objects = new List<WarehousemanPwaObjectListItemResponse>(objectRows.Count);
        foreach (var x in objectRows)
        {
            var receiptSeriesStatus = receiptSeriesStatuses.GetValueOrDefault(x.ObjectId, "empty");
            var receiptGateStatus = string.Equals(receiptSeriesStatus, "complete", StringComparison.Ordinal)
                ? "ready"
                : (await _receiptGateReader.Load(orderId, x.ObjectId, ct)).Status;

            objects.Add(new WarehousemanPwaObjectListItemResponse(
                x.ObjectId,
                x.Name,
                x.Tag,
                x.Status,
                receiptSeriesStatus,
                receiptGateStatus));
        }

        var response = new WarehousemanPwaTaskDetailsResponse(
            order.Id,
            order.OrderNumber,
            order.ExecutionDate.ToString("yyyy-MM-dd"),
            order.Location ?? string.Empty,
            new WarehousemanPwaTaskSummaryResponse(
                task.Status,
                task.CanComplete,
                task.CompletedAt,
                task.CompletedObjects,
                task.TotalObjects),
            objects);

        return new OrdersUseCaseResult.Success(Results.Ok(response));
    }

    private async Task<WarehousemanPwaReceiptReadinessResponse> BuildReceiptReadiness(Guid orderId, CancellationToken ct)
    {
        var receiptSeriesStatuses = await _taskStateReader.GetReceiptSeriesStatuses(orderId, ct);
        var readyObjects = 0;
        var inProgressObjects = 0;
        var blockedObjects = 0;
        var blockers = new List<string>();
        var seenBlockers = new HashSet<string>(StringComparer.Ordinal);

        foreach (var (objectId, receiptSeriesStatus) in receiptSeriesStatuses)
        {
            if (string.Equals(receiptSeriesStatus, "complete", StringComparison.Ordinal))
                continue;

            if (string.Equals(receiptSeriesStatus, "in_progress", StringComparison.Ordinal))
            {
                inProgressObjects++;
                continue;
            }

            var gate = await _receiptGateReader.Load(orderId, objectId, ct);
            if (string.Equals(gate.Status, "ready", StringComparison.Ordinal))
            {
                readyObjects++;
                continue;
            }

            if (!string.Equals(gate.Status, "blocked", StringComparison.Ordinal))
                continue;

            blockedObjects++;
            foreach (var blocker in gate.Blockers)
            {
                if (seenBlockers.Add(blocker))
                    blockers.Add(blocker);
            }
        }

        return new WarehousemanPwaReceiptReadinessResponse(
            readyObjects,
            inProgressObjects,
            blockedObjects,
            blockers);
    }

    private static OrdersUseCaseResult PermissionDenied()
        => new OrdersUseCaseResult.Forbidden(
            Results.Json(
                new
                {
                    code = "PERMISSION_DENIED",
                    fieldErrors = Array.Empty<object>(),
                },
                statusCode: StatusCodes.Status403Forbidden));

    private static OrdersUseCaseResult ScopeViolation()
        => new OrdersUseCaseResult.TenantScopeViolation(
            Results.Json(
                new
                {
                    code = "TENANT_SCOPE_VIOLATION",
                    fieldErrors = Array.Empty<object>(),
                },
                statusCode: StatusCodes.Status403Forbidden));

    private static OrdersUseCaseResult NotFound()
        => new OrdersUseCaseResult.NotFound(
            Results.Json(
                new
                {
                    code = "ORDER_NOT_FOUND",
                    fieldErrors = Array.Empty<object>(),
                },
                statusCode: StatusCodes.Status404NotFound));

    private sealed record WarehousemanPwaTaskListRow(
        Guid OrderId,
        string OrderNumber,
        DateOnly ExecutionDate,
        string? Location);

    private sealed record WarehousemanPwaObjectListRow(
        Guid ObjectId,
        string Name,
        string Tag,
        string Status);
}
