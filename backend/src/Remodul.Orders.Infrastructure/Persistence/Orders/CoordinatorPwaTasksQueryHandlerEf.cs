using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class CoordinatorPwaTasksQueryHandlerEf(DbContext db, OrdersReadScopeService scopeService)
{
    private const int AlertsLimit = 30;
    private readonly DbContext _db = db;
    private readonly OrdersReadScopeService _scopeService = scopeService;

    public async Task<OrdersUseCaseResult> List(OrdersActorContext actor, CancellationToken ct)
    {
        if (actor.Role != OrdersRole.Koordynator)
        {
            return PermissionDenied();
        }

        var scopedOrders = await _scopeService.BuildScopedOrdersQuery(actor, ct);
        var alerts = await BuildAlertsQuery(scopedOrders)
            .Take(AlertsLimit)
            .ToListAsync(ct);

        var active = await scopedOrders
            .Where(order => order.BusinessStatus != "Draft"
                            && order.BusinessStatus != "Odwolane"
                            && order.BusinessStatus != "Zamkniete")
            .OrderBy(order => order.ExecutionDate)
            .ThenBy(order => order.OrderNumber)
            .Select(order => new CoordinatorPwaTaskListItemResponse(
                order.Id,
                order.OrderNumber,
                order.Location ?? string.Empty,
                order.ExecutionDate.ToString("yyyy-MM-dd"),
                order.BusinessStatus))
            .ToListAsync(ct);

        var response = new CoordinatorPwaTasksResponse(
            alerts.Select(ToAlertResponse).ToList(),
            active);

        return new OrdersUseCaseResult.Success(Results.Ok(response));
    }

    public async Task<OrdersUseCaseResult> Get(Guid orderId, OrdersActorContext actor, CancellationToken ct)
    {
        if (actor.Role != OrdersRole.Koordynator)
        {
            return PermissionDenied();
        }

        var order = await _db.Set<OrderV2OrderEntity>()
            .AsNoTracking()
            .SingleOrDefaultAsync(x => x.Id == orderId, ct);
        if (order is null)
        {
            return NotFound();
        }

        if (!await _scopeService.IsOrderInActorScope(actor, order, ct))
        {
            return ScopeViolation();
        }

        var latestAlert = await _db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(history => history.OrderId == orderId
                              && (history.EventType == "OrderSubmitted"
                                  || (history.EventType == "OrderCancelled" && history.ActorRole == "Specjalista")))
            .OrderByDescending(history => history.OccurredAt)
            .ThenByDescending(history => history.Id)
            .Select(history => new CoordinatorPwaAlertRow(
                order.Id,
                order.OrderNumber,
                history.EventType,
                order.Location,
                history.OccurredAt))
            .FirstOrDefaultAsync(ct);

        var response = new CoordinatorPwaTaskDetailsResponse(
            order.Id,
            order.OrderNumber,
            order.Location ?? string.Empty,
            order.ExecutionDate.ToString("yyyy-MM-dd"),
            order.BusinessStatus,
            latestAlert is null ? null : ToAlertResponse(latestAlert));

        return new OrdersUseCaseResult.Success(Results.Ok(response));
    }

    private IQueryable<CoordinatorPwaAlertRow> BuildAlertsQuery(IQueryable<OrderV2OrderEntity> scopedOrders)
        => from history in _db.Set<OrderV2HistoryEntryEntity>().AsNoTracking()
           join order in scopedOrders on history.OrderId equals order.Id
           where (history.EventType == "OrderSubmitted"
                  || (history.EventType == "OrderCancelled" && history.ActorRole == "Specjalista"))
           orderby history.OccurredAt descending, history.Id descending
           select new CoordinatorPwaAlertRow(
               order.Id,
               order.OrderNumber,
               history.EventType,
               order.Location,
               history.OccurredAt);

    private static CoordinatorPwaAlertItemResponse ToAlertResponse(CoordinatorPwaAlertRow row)
    {
        var eventKind = MapEventKind(row.EventType);
        return new CoordinatorPwaAlertItemResponse(
            row.OrderId,
            row.OrderNumber,
            eventKind,
            MapEventLabel(eventKind),
            row.Location ?? string.Empty,
            row.OccurredAt);
    }

    private static string MapEventKind(string eventType)
        => eventType switch
        {
            "OrderSubmitted" => "NewOrder",
            "OrderCancelled" => "SpecialistResigned",
            _ => string.Empty,
        };

    private static string MapEventLabel(string eventKind)
        => eventKind switch
        {
            "NewOrder" => "Nowe zlecenie",
            "SpecialistResigned" => "Rezygnacja z zlecenia przez specjaliste",
            _ => string.Empty,
        };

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

    private sealed record CoordinatorPwaAlertRow(
        Guid OrderId,
        string OrderNumber,
        string EventType,
        string? Location,
        DateTimeOffset OccurredAt);
}
