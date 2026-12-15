using System.Text.Json;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Application.Workflow;
using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Application.UseCases.ForemanWorkflow;

public sealed class ForemanIssueUseCases(
    IOrderForemanCommandStore commandStore,
    IOrderForemanHistoryStore historyStore)
{
    public async Task<OrdersUseCaseResult> ReportTowarIssue(
        Guid orderId,
        int photosCount,
        string? note,
        string? mutationId,
        OrdersActorContext actor,
        CancellationToken ct)
    {
        if (photosCount < 1)
            return ValidationRequired("photosCount", "At least one photo is required.");

        var order = await commandStore.LoadOrder(orderId, ct);
        if (order is null)
            return NotFound("ORDER_NOT_FOUND");

        var accessViolation = await EnsureMobileForemanAccess(order, actor, "foreman-issue-towar", ct);
        if (accessViolation is not null)
            return accessViolation;

        if (!IsInExecution(order))
            return TransitionNotAllowed();

        var alreadyReported = await historyStore.Exists(orderId, ForemanHistoryEventKind.IssueTowarReported, ct);
        if (alreadyReported)
            return EmptySuccess();

        historyStore.Append(
            new ForemanHistoryAppend(
                orderId,
                DateTimeOffset.UtcNow,
                ForemanHistoryEventKind.IssueTowarReported,
                actor.RoleWire,
                actor.AccountId,
                JsonSerializer.Serialize(new
                {
                    issueType = "towar",
                    photosCount,
                    note,
                    mutationId,
                })));

        await commandStore.SaveChanges(ct);
        return EmptySuccess();
    }

    public async Task<OrdersUseCaseResult> ReportScopeIssue(
        Guid orderId,
        string scopeType,
        int photosCount,
        string? note,
        string? mutationId,
        OrdersActorContext actor,
        CancellationToken ct)
    {
        if (!ForemanWorkflowVocabularyWireMapper.TryParseScopeIssueType(scopeType, out var parsedScopeType))
            return ValidationRequired("scopeType", "Supported: expand, reduce.");

        if (photosCount < 1)
            return ValidationRequired("photosCount", "At least one photo is required.");

        var order = await commandStore.LoadOrder(orderId, ct);
        if (order is null)
            return NotFound("ORDER_NOT_FOUND");

        var accessViolation = await EnsureMobileForemanAccess(order, actor, "foreman-issue-scope", ct);
        if (accessViolation is not null)
            return accessViolation;

        if (!IsInExecution(order))
            return TransitionNotAllowed();

        var normalizedMutationId = NormalizeOptional(mutationId);
        if (!string.IsNullOrWhiteSpace(normalizedMutationId))
        {
            var existingPayload = await historyStore.FindPayloadByMutation(
                orderId,
                ForemanHistoryEventKind.IssueScopeReported,
                normalizedMutationId,
                ct);
            if (existingPayload is not null)
                return new OrdersUseCaseResult.Success(new { requestId = TryReadPayloadString(existingPayload, "requestId") ?? string.Empty });
        }

        var requestId = $"scope-{Guid.NewGuid():N}";
        historyStore.Append(
            new ForemanHistoryAppend(
                orderId,
                DateTimeOffset.UtcNow,
                ForemanHistoryEventKind.IssueScopeReported,
                actor.RoleWire,
                actor.AccountId,
                JsonSerializer.Serialize(new
                {
                    requestId,
                    scopeType = ForemanWorkflowVocabularyWireMapper.ToWire(parsedScopeType),
                    photosCount,
                    note,
                    mutationId = normalizedMutationId,
                })));

        await commandStore.SaveChanges(ct);
        return new OrdersUseCaseResult.Success(new { requestId });
    }

    public async Task<OrdersUseCaseResult> DecideScopeIssue(
        Guid orderId,
        string requestId,
        string decision,
        string? note,
        string? mutationId,
        OrdersActorContext actor,
        CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(requestId))
            return ValidationRequired("requestId", "Required.");

        if (!ForemanWorkflowVocabularyWireMapper.TryParseDecision(decision, out var parsedDecision))
            return ValidationRequired("decision", "Supported: approved, rejected.");

        var order = await commandStore.LoadOrder(orderId, ct);
        if (order is null)
            return NotFound("ORDER_NOT_FOUND");

        if (actor.Role != OrdersRole.Koordynator)
            return PermissionDenied(actor, "orders", "foreman-issue-scope-decision");

        if (order.ContractorAccountId != actor.TenantAccountId)
            return TenantScopeViolation(actor, "orders", "foreman-issue-scope-decision");

        if (!IsInExecution(order))
            return TransitionNotAllowed();

        var normalizedRequestId = requestId.Trim();
        var scopeRequestExists = await historyStore.ExistsByRequestId(
            orderId,
            ForemanHistoryEventKind.IssueScopeReported,
            normalizedRequestId,
            ct);
        if (!scopeRequestExists)
            return NotFound("FOREMAN_SCOPE_REQUEST_NOT_FOUND");

        var normalizedMutationId = NormalizeOptional(mutationId);
        if (!string.IsNullOrWhiteSpace(normalizedMutationId))
        {
            var duplicateMutation = await historyStore.ExistsByMutation(
                orderId,
                ForemanHistoryEventKind.IssueScopeDecided,
                normalizedMutationId,
                ct);
            if (duplicateMutation)
                return EmptySuccess();
        }

        var alreadyDecided = await historyStore.ExistsByRequestId(
            orderId,
            ForemanHistoryEventKind.IssueScopeDecided,
            normalizedRequestId,
            ct);
        if (alreadyDecided)
            return EmptySuccess();

        historyStore.Append(
            new ForemanHistoryAppend(
                orderId,
                DateTimeOffset.UtcNow,
                ForemanHistoryEventKind.IssueScopeDecided,
                actor.RoleWire,
                actor.AccountId,
                JsonSerializer.Serialize(new
                {
                    requestId = normalizedRequestId,
                    decision = ForemanWorkflowVocabularyWireMapper.ToWire(parsedDecision),
                    note,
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

    private static OrdersUseCaseResult ValidationRequired(string field, string message)
        => new OrdersUseCaseResult.Validation(new
        {
            code = "VALIDATION_REQUIRED_FIELD",
            fieldErrors = new[]
            {
                new { field, message },
            },
        });

    private static OrdersUseCaseResult TransitionNotAllowed()
        => new OrdersUseCaseResult.Conflict(ErrorPayload("VALIDATION_TRANSITION_NOT_ALLOWED"));

    private static OrdersUseCaseResult PermissionDenied(OrdersActorContext actor, string resource, string action)
        => new OrdersUseCaseResult.Forbidden(AccessErrorPayload("PERMISSION_DENIED", actor, resource, action));

    private static OrdersUseCaseResult TenantScopeViolation(OrdersActorContext actor, string resource, string action)
        => new OrdersUseCaseResult.TenantScopeViolation(AccessErrorPayload("TENANT_SCOPE_VIOLATION", actor, resource, action));

    private static OrdersUseCaseResult NotFound(string code)
        => new OrdersUseCaseResult.NotFound(ErrorPayload(code));

    private static OrdersUseCaseResult EmptySuccess()
        => new OrdersUseCaseResult.Success(new { });

    private static object ErrorPayload(string code)
        => new
        {
            code,
            fieldErrors = Array.Empty<object>(),
        };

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

    private static string? NormalizeOptional(string? value)
        => string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    private static string? TryReadPayloadString(string payloadJson, string propertyName)
    {
        try
        {
            using var document = JsonDocument.Parse(payloadJson);
            if (!document.RootElement.TryGetProperty(propertyName, out var property))
                return null;

            return property.ValueKind == JsonValueKind.String
                ? property.GetString()
                : null;
        }
        catch (JsonException)
        {
            return null;
        }
    }
}
