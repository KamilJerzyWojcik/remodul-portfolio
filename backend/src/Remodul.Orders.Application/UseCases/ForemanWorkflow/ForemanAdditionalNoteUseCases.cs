using System.Text.Json;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Application.UseCases.ForemanWorkflow;

public sealed class ForemanAdditionalNoteUseCases(
    IOrderForemanCommandStore commandStore,
    IOrderForemanHistoryStore historyStore)
{
    public async Task<OrdersUseCaseResult> Add(
        Guid orderId,
        string body,
        string mutationId,
        OrdersActorContext actor,
        CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(body))
            return Validation("body", "Required.");
        if (string.IsNullOrWhiteSpace(mutationId))
            return Validation("mutationId", "Required.");

        var order = await commandStore.LoadOrder(orderId, ct);
        if (order is null)
            return NotFound("ORDER_NOT_FOUND");

        var accessViolation = await EnsureMobileForemanAccess(order, actor, "foreman-additional-note-add", ct);
        if (accessViolation is not null)
            return accessViolation;
        if (!IsInExecution(order))
            return Conflict("VALIDATION_TRANSITION_NOT_ALLOWED");

        var normalizedMutationId = mutationId.Trim();
        if (await historyStore.ExistsByMutation(orderId, ForemanHistoryEventKind.AdditionalNoteAdded, normalizedMutationId, ct))
            return EmptySuccess();

        historyStore.Append(new ForemanHistoryAppend(
            orderId,
            DateTimeOffset.UtcNow,
            ForemanHistoryEventKind.AdditionalNoteAdded,
            actor.RoleWire,
            actor.AccountId,
            JsonSerializer.Serialize(new
            {
                body = body.Trim(),
                mutationId = normalizedMutationId,
            })));

        await commandStore.SaveChanges(ct);
        return EmptySuccess();
    }

    private async Task<OrdersUseCaseResult?> EnsureMobileForemanAccess(
        ForemanOrderCommandScope order,
        OrdersActorContext actor,
        string action,
        CancellationToken ct)
    {
        if (!IsMobileForemanRole(actor.Role))
            return PermissionDenied(actor, "orders", action);
        if (order.ContractorAccountId != actor.TenantAccountId)
            return TenantScopeViolation(actor, "orders", action);
        if (!await commandStore.IsOrderInActorScope(actor, order.OrderId, ct))
            return NotFound("ORDER_ASSIGNMENT_NOT_FOUND");
        return null;
    }

    private static bool IsMobileForemanRole(OrdersRole role)
        => role is OrdersRole.Podwykonawca or OrdersRole.Pracownik;

    private static bool IsInExecution(ForemanOrderCommandScope order)
        => OrderStatusMapper.TryParse(order.BusinessStatus, out var status)
           && status == OrderStatus.WRealizacji;

    private static OrdersUseCaseResult Validation(string field, string message)
        => new OrdersUseCaseResult.Validation(new { code = "VALIDATION_REQUIRED_FIELD", fieldErrors = new[] { new { field, message } } });

    private static OrdersUseCaseResult PermissionDenied(OrdersActorContext actor, string resource, string action)
        => new OrdersUseCaseResult.Forbidden(AccessErrorPayload("PERMISSION_DENIED", actor, resource, action));

    private static OrdersUseCaseResult TenantScopeViolation(OrdersActorContext actor, string resource, string action)
        => new OrdersUseCaseResult.TenantScopeViolation(AccessErrorPayload("TENANT_SCOPE_VIOLATION", actor, resource, action));

    private static OrdersUseCaseResult NotFound(string code)
        => new OrdersUseCaseResult.NotFound(ErrorPayload(code));

    private static OrdersUseCaseResult Conflict(string code)
        => new OrdersUseCaseResult.Conflict(ErrorPayload(code));

    private static OrdersUseCaseResult EmptySuccess()
        => new OrdersUseCaseResult.Success(new { });

    private static object ErrorPayload(string code)
        => new { code, fieldErrors = Array.Empty<object>() };

    private static object AccessErrorPayload(string code, OrdersActorContext actor, string resource, string action)
        => new
        {
            code,
            fieldErrors = new[]
            {
                new { field = "resource", message = resource },
                new { field = "action", message = action },
                new { field = "role", message = actor.RoleWire },
            },
        };
}
