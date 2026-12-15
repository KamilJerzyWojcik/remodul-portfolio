using System.Text.Json.Nodes;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Remodul.Orders.Application.ReadModels;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class OrderHistoryQueryHandlerEf(
    DbContext db,
    OrdersReadScopeService scopeService)
{
    private readonly DbContext _db = db;
    private readonly OrdersReadScopeService _scopeService = scopeService;

    public async Task<OrdersUseCaseResult> GetOrderHistory(Guid orderId, OrdersActorContext actor, CancellationToken ct)
    {
        var order = await _db.Set<OrderV2OrderEntity>()
            .AsNoTracking()
            .SingleOrDefaultAsync(x => x.Id == orderId, ct);

        if (order is null)
            return new OrdersUseCaseResult.NotFound(
                Results.Json(new { code = "ORDER_NOT_FOUND", fieldErrors = Array.Empty<object>() }, statusCode: StatusCodes.Status404NotFound));

        if (!await _scopeService.IsOrderInActorScope(actor, order, ct))
        {
            return new OrdersUseCaseResult.TenantScopeViolation(
                Results.Json(
                    new
                    {
                        code = "TENANT_SCOPE_VIOLATION",
                        fieldErrors = new[]
                        {
                            new { field = "resource", message = "orders.history" },
                            new { field = "action", message = "list" },
                            new { field = "role", message = actor.RoleWire },
                        },
                    },
                    statusCode: StatusCodes.Status403Forbidden));
        }

        var history = await _db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == orderId)
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .ToListAsync(ct);

        var orderedHistory = OrdersQueryReadModelFacade.MapHistoryItems(history.Select(x => new OrderHistoryEntryReadModel(
            x.Id,
            x.OrderId,
            x.EventType,
            x.ActorRole,
            x.OccurredAt,
            x.PayloadJson)));

        var response = orderedHistory.Select(x => new OrderHistoryItemResponse(
                x.Id,
                x.OrderId,
                x.EventType,
                x.ActorRole,
                x.OccurredAt.ToString("O"),
                OrdersV2PayloadRules.ParsePayload(x.PayloadJson)))
            .ToList();

        return new OrdersUseCaseResult.Success(Results.Ok(response));
    }

    private sealed record OrderHistoryItemResponse(
        Guid HistoryEntryId,
        Guid OrderId,
        string EventType,
        string ActorRole,
        string OccurredAt,
        JsonObject? Payload);
}
