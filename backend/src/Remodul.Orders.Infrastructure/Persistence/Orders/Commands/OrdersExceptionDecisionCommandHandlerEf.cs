using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class OrdersExceptionDecisionCommandHandlerEf(DbContext db)
{
    private readonly DbContext _db = db;

    public async Task<OrdersUseCaseResult> DecideException(
        Guid orderId,
        OrderExceptionDecision decision,
        string? reason,
        OrdersActorContext actor,
        CancellationToken ct)
    {
        var order = await _db.Set<OrderV2OrderEntity>().SingleOrDefaultAsync(x => x.Id == orderId, ct);
        if (order is null)
            return new OrdersUseCaseResult.NotFound(
                Results.Json(new { code = "ORDER_NOT_FOUND", fieldErrors = Array.Empty<object>() }, statusCode: StatusCodes.Status404NotFound));

        if (actor.Role != OrdersRole.Koordynator)
            return PermissionDenied(actor, "orders.exception", "decision");

        if (order.ContractorAccountId != actor.TenantAccountId)
            return TenantScopeViolation(actor, "orders.exception", "decision");

        if (!order.ExceptionMode)
            return new OrdersUseCaseResult.Conflict(
                Results.Json(new { code = "VALIDATION_TRANSITION_NOT_ALLOWED", fieldErrors = Array.Empty<object>() }, statusCode: StatusCodes.Status409Conflict));

        var alreadyDecided = await _db.Set<OrderV2ExceptionDecisionEntity>().AsNoTracking().AnyAsync(x => x.OrderId == orderId, ct);
        if (alreadyDecided)
            return new OrdersUseCaseResult.Conflict(
                Results.Json(new { code = "VALIDATION_TRANSITION_NOT_ALLOWED", fieldErrors = Array.Empty<object>() }, statusCode: StatusCodes.Status409Conflict));

        _db.Set<OrderV2ExceptionDecisionEntity>().Add(new OrderV2ExceptionDecisionEntity
        {
            Id = Guid.NewGuid(),
            OrderId = orderId,
            Decision = OrderExceptionDecisionMapper.ToWire(decision),
            DecidedByAccountId = actor.AccountId,
            DecidedByRole = actor.RoleWire,
            Reason = string.IsNullOrWhiteSpace(reason) ? null : reason.Trim(),
            DecidedAt = DateTimeOffset.UtcNow,
        });

        if (decision == OrderExceptionDecision.Approved)
        {
            AddHistory(orderId, actor, "ExceptionApprovedByCoordinator");
        }
        else
        {
            order.BusinessStatus = "Odwolane";
            order.UpdatedAt = DateTimeOffset.UtcNow;
            AddHistory(orderId, actor, "ExceptionRejectedByCoordinator");
        }

        await _db.SaveChangesAsync(ct);
        return new OrdersUseCaseResult.Success(Results.Ok());
    }

    private void AddHistory(Guid orderId, OrdersActorContext actor, string eventType, object? payload = null)
    {
        _db.Set<OrderV2HistoryEntryEntity>().Add(new OrderV2HistoryEntryEntity
        {
            Id = Guid.NewGuid(),
            OrderId = orderId,
            OccurredAt = DateTimeOffset.UtcNow,
            EventType = eventType,
            ActorRole = actor.RoleWire,
            ActorAccountId = actor.AccountId,
            PayloadJson = payload is null ? null : System.Text.Json.JsonSerializer.Serialize(payload),
        });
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
}
