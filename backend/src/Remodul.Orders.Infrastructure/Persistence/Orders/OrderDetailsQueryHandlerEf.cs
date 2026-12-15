using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class OrderDetailsQueryHandlerEf(
    DbContext db,
    OrdersReadScopeService scopeService,
    OrderStateProjectionBuilder projectionBuilder,
    PartnerOrderViewProjectionBuilder partnerOrderViewProjectionBuilder,
    WarehousemanTaskStateReader warehousemanTaskStateReader)
{
    private readonly DbContext _db = db;
    private readonly OrdersReadScopeService _scopeService = scopeService;
    private readonly OrderStateProjectionBuilder _projectionBuilder = projectionBuilder;
    private readonly PartnerOrderViewProjectionBuilder _partnerOrderViewProjectionBuilder = partnerOrderViewProjectionBuilder;
    private readonly WarehousemanTaskStateReader _warehousemanTaskStateReader = warehousemanTaskStateReader;

    public async Task<OrdersUseCaseResult> GetOrder(Guid orderId, OrdersActorContext actor, CancellationToken ct)
    {
        var (order, error) = await LoadOrderInScope(orderId, actor, ct);
        if (error is not null)
            return error;

        var state = await _projectionBuilder.Build(
            order!,
            actor.Role,
            includePartnerEmail: actor.Role != OrdersRole.Podwykonawca,
            ct);
        if (actor.Role == OrdersRole.Magazynier)
        {
            var warehousemanTask = await _warehousemanTaskStateReader.GetTaskSummary(order!.Id, actor.AccountId, ct);
            state = state with
            {
                WarehousemanTask = new WarehousemanTaskSummaryResponse(
                    warehousemanTask.Status,
                    warehousemanTask.CanComplete,
                    warehousemanTask.CompletedAt,
                    warehousemanTask.CompletedObjects,
                    warehousemanTask.TotalObjects),
            };
        }

        return new OrdersUseCaseResult.Success(Results.Ok(state));
    }

    public async Task<OrdersUseCaseResult> GetPartnerView(Guid orderId, OrdersActorContext actor, CancellationToken ct)
    {
        var (order, error) = await LoadOrderInScope(orderId, actor, ct);
        if (error is not null)
            return error;

        var response = await _partnerOrderViewProjectionBuilder.Build(order!, actor, ct);
        return new OrdersUseCaseResult.Success(Results.Ok(response));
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
                new OrdersUseCaseResult.NotFound(
                    Results.Json(new { code = "ORDER_NOT_FOUND", fieldErrors = Array.Empty<object>() }, statusCode: StatusCodes.Status404NotFound)));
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
}
