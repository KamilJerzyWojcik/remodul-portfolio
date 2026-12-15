using System.Text.Json;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.Workflow;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Application.UseCases.ForemanWorkflow;

public sealed class ForemanWorkflowUseCases(
    IOrderForemanCommandStore commandStore,
    IOrderForemanHistoryStore historyStore,
    IOrderForemanMediaReadPort mediaReadPort,
    IOrderForemanActionNotificationPort actionNotificationPort)
{
    private const int RequiredBeforePhotosCount = 3;
    private const int RequiredAfterPhotosCount = 2;

    public async Task<OrdersUseCaseResult> StartBefore(
        Guid orderId,
        string? mutationId,
        OrdersActorContext actor,
        CancellationToken ct)
    {
        var order = await commandStore.LoadOrder(orderId, ct);
        if (order is null)
            return NotFound("ORDER_NOT_FOUND");

        var accessViolation = await EnsureMobileForemanAccess(order, actor, "foreman-before-start", ct);
        if (accessViolation is not null)
            return accessViolation;

        if (!IsInExecution(order))
            return TransitionNotAllowed();

        var workflowState = await commandStore.GetWorkflowState(orderId, ct);
        if (workflowState.BeforeStatus is ForemanWorkflowStepStatus.InProgress or ForemanWorkflowStepStatus.Submitted or ForemanWorkflowStepStatus.Confirmed)
            return EmptySuccess();

        var normalizedMutationId = NormalizeOptional(mutationId);
        if (!string.IsNullOrWhiteSpace(normalizedMutationId))
        {
            var duplicate = await historyStore.ExistsByMutation(
                orderId,
                ForemanHistoryEventKind.BeforeStarted,
                normalizedMutationId,
                ct);
            if (duplicate)
                return EmptySuccess();
        }

        var occurredAt = DateTimeOffset.UtcNow;
        historyStore.Append(
            new ForemanHistoryAppend(
                orderId,
                occurredAt,
                ForemanHistoryEventKind.BeforeStarted,
                actor.RoleWire,
                actor.AccountId,
                JsonSerializer.Serialize(new
                {
                    startedBy = actor.RoleWire,
                    mutationId = normalizedMutationId,
                })));

        workflowState = OrderForemanWorkflowStateMachine.ApplyBeforeStarted(workflowState, occurredAt);
        commandStore.ApplyWorkflowState(orderId, workflowState, occurredAt);
        await commandStore.SaveChanges(ct);

        return EmptySuccess();
    }

    public async Task<OrdersUseCaseResult> SubmitBefore(
        Guid orderId,
        IReadOnlyList<string> activeClientMediaIds,
        string? mutationId,
        OrdersActorContext actor,
        CancellationToken ct)
    {
        var order = await commandStore.LoadOrder(orderId, ct);
        if (order is null)
            return NotFound("ORDER_NOT_FOUND");

        var accessViolation = await EnsureMobileForemanAccess(order, actor, "foreman-before-submit", ct);
        if (accessViolation is not null)
            return accessViolation;

        if (!IsInExecution(order))
            return TransitionNotAllowed();

        var workflowState = await commandStore.GetWorkflowState(orderId, ct);
        if (workflowState.BeforeStatus == ForemanWorkflowStepStatus.Submitted && workflowState.BeforeApprovalState == ForemanApprovalState.Pending)
            return EmptySuccess();
        if (workflowState.BeforeStatus == ForemanWorkflowStepStatus.Confirmed && workflowState.BeforeApprovalState == ForemanApprovalState.Approved)
            return EmptySuccess();

        var normalizedMutationId = NormalizeOptional(mutationId);
        if (!string.IsNullOrWhiteSpace(normalizedMutationId))
        {
            var duplicate = await historyStore.ExistsByMutation(orderId, ForemanHistoryEventKind.BeforeSubmitted, normalizedMutationId, ct);
            if (duplicate)
                return EmptySuccess();
        }

        var activeBeforeMedia = (await mediaReadPort.LoadActiveCompletedMedia(orderId, ct))
            .Where(item => string.Equals(item.Context, OrderForemanWorkflowWireContract.Steps.Before, StringComparison.OrdinalIgnoreCase))
            .ToList();
        var normalizedActiveClientMediaIds = ForemanWorkflowMediaSnapshotPolicy.NormalizeClientMediaIds(activeClientMediaIds);
        if (normalizedActiveClientMediaIds.Count == 0 && workflowState.BeforeApprovalState == ForemanApprovalState.Rejected)
        {
            normalizedActiveClientMediaIds = activeBeforeMedia
                .Where(item => !string.IsNullOrWhiteSpace(item.ClientMediaId))
                .Select(item => item.ClientMediaId!)
                .Distinct(StringComparer.Ordinal)
                .OrderBy(id => id, StringComparer.Ordinal)
                .ToList();
        }

        if (activeBeforeMedia.Count < RequiredBeforePhotosCount)
            return Conflict("FOREMAN_BEFORE_MINIMUM_MEDIA_NOT_MET");

        if (!ForemanWorkflowMediaSnapshotPolicy.MatchesClientMediaSnapshot(activeBeforeMedia, normalizedActiveClientMediaIds))
            return Conflict("FOREMAN_MEDIA_SNAPSHOT_MISMATCH");

        var occurredAt = DateTimeOffset.UtcNow;
        var historyEntryId = historyStore.Append(
            new ForemanHistoryAppend(
                orderId,
                occurredAt,
                ForemanHistoryEventKind.BeforeSubmitted,
                actor.RoleWire,
                actor.AccountId,
                JsonSerializer.Serialize(new
                {
                    submittedBy = actor.RoleWire,
                    activeClientMediaIds = normalizedActiveClientMediaIds,
                    snapshotPhotos = ForemanWorkflowMediaSnapshotPolicy.BuildBeforeSubmitSnapshotPhotos(activeBeforeMedia, normalizedActiveClientMediaIds),
                    mutationId = normalizedMutationId,
                })));

        workflowState = OrderForemanWorkflowStateMachine.ApplyBeforeSubmitted(workflowState, occurredAt);
        commandStore.ApplyWorkflowState(orderId, workflowState, occurredAt);
        await commandStore.SaveChanges(ct);
        await actionNotificationPort.NotifyPartnerBeforeReviewPending(orderId, historyEntryId, ct);

        return EmptySuccess();
    }

    public async Task<OrdersUseCaseResult> SubmitAfter(
        Guid orderId,
        IReadOnlyList<string> activeClientMediaIds,
        string? mutationId,
        OrdersActorContext actor,
        CancellationToken ct)
    {
        var order = await commandStore.LoadOrder(orderId, ct);
        if (order is null)
            return NotFound("ORDER_NOT_FOUND");

        var accessViolation = await EnsureMobileForemanAccess(order, actor, "foreman-after-submit", ct);
        if (accessViolation is not null)
            return accessViolation;

        if (!IsInExecution(order))
            return TransitionNotAllowed();

        var workflowState = await commandStore.GetWorkflowState(orderId, ct);
        if (workflowState.AfterStatus is ForemanWorkflowStepStatus.Submitted or ForemanWorkflowStepStatus.Confirmed)
            return EmptySuccess();
        if (workflowState.DuringStatus != ForemanWorkflowStepStatus.Confirmed)
            return TransitionNotAllowed();

        var normalizedMutationId = NormalizeOptional(mutationId);
        if (!string.IsNullOrWhiteSpace(normalizedMutationId))
        {
            var duplicate = await historyStore.ExistsByMutation(orderId, ForemanHistoryEventKind.AfterSubmitted, normalizedMutationId, ct);
            if (duplicate)
                return EmptySuccess();
        }

        var normalizedActiveClientMediaIds = ForemanWorkflowMediaSnapshotPolicy.NormalizeClientMediaIds(activeClientMediaIds);
        var activeAfterMedia = (await mediaReadPort.LoadActiveCompletedMedia(orderId, ct))
            .Where(item => string.Equals(item.Context, OrderForemanWorkflowWireContract.Steps.After, StringComparison.OrdinalIgnoreCase))
            .ToList();
        if (activeAfterMedia.Count < RequiredAfterPhotosCount)
            return Conflict("FOREMAN_AFTER_MINIMUM_MEDIA_NOT_MET");

        if (!ForemanWorkflowMediaSnapshotPolicy.MatchesClientMediaSnapshot(activeAfterMedia, normalizedActiveClientMediaIds))
            return Conflict("FOREMAN_MEDIA_SNAPSHOT_MISMATCH");

        var occurredAt = DateTimeOffset.UtcNow;
        var historyEntryId = historyStore.Append(
            new ForemanHistoryAppend(
                orderId,
                occurredAt,
                ForemanHistoryEventKind.AfterSubmitted,
                actor.RoleWire,
                actor.AccountId,
                JsonSerializer.Serialize(new
                {
                    submittedBy = actor.RoleWire,
                    activeClientMediaIds = normalizedActiveClientMediaIds,
                    snapshotPhotos = ForemanWorkflowMediaSnapshotPolicy.BuildSubmitSnapshotPhotos(activeAfterMedia, normalizedActiveClientMediaIds, resolveLabel: _ => null),
                    mutationId = normalizedMutationId,
                })));

        workflowState = OrderForemanWorkflowStateMachine.ApplyAfterSubmitted(workflowState, occurredAt);
        commandStore.ApplyWorkflowState(orderId, workflowState, occurredAt);
        await commandStore.SaveChanges(ct);
        await actionNotificationPort.NotifyPartnerAfterReviewPending(orderId, historyEntryId, ct);

        return EmptySuccess();
    }

    public async Task<OrdersUseCaseResult> FinalizeAfter(
        Guid orderId,
        string? mutationId,
        OrdersActorContext actor,
        CancellationToken ct)
    {
        var order = await commandStore.LoadOrder(orderId, ct);
        if (order is null)
            return NotFound("ORDER_NOT_FOUND");

        var accessViolation = await EnsureMobileForemanAccess(order, actor, "foreman-after-finalize", ct);
        if (accessViolation is not null)
            return accessViolation;

        if (!IsInExecution(order))
            return TransitionNotAllowed();

        var workflowState = await commandStore.GetWorkflowState(orderId, ct);
        if (workflowState.AfterStatus == ForemanWorkflowStepStatus.Confirmed && workflowState.CurrentStep == ForemanWorkflowStep.Done)
            return EmptySuccess();
        if (workflowState.AfterStatus != ForemanWorkflowStepStatus.Confirmed)
            return TransitionNotAllowed();

        var normalizedMutationId = NormalizeOptional(mutationId);
        if (!string.IsNullOrWhiteSpace(normalizedMutationId))
        {
            var duplicate = await historyStore.ExistsByMutation(orderId, ForemanHistoryEventKind.AfterFinalized, normalizedMutationId, ct);
            if (duplicate)
                return EmptySuccess();
        }

        var occurredAt = DateTimeOffset.UtcNow;
        historyStore.Append(
            new ForemanHistoryAppend(
                orderId,
                occurredAt,
                ForemanHistoryEventKind.AfterFinalized,
                actor.RoleWire,
                actor.AccountId,
                JsonSerializer.Serialize(new
                {
                    finalizedBy = actor.RoleWire,
                    mutationId = normalizedMutationId,
                })));

        workflowState = OrderForemanWorkflowStateMachine.ApplyAfterFinalized(workflowState, occurredAt);
        commandStore.ApplyWorkflowState(orderId, workflowState, occurredAt);
        await commandStore.SaveChanges(ct);

        return EmptySuccess();
    }

    public Task<OrdersUseCaseResult> DecideBefore(
        Guid orderId,
        string decision,
        string? note,
        string? mutationId,
        OrdersActorContext actor,
        CancellationToken ct)
        => DecideReview(
            orderId,
            decision,
            note,
            mutationId,
            actor,
            ForemanHistoryEventKind.BeforePartnerDecided,
            "foreman-before-decision",
            isBefore: true,
            ct);

    public Task<OrdersUseCaseResult> DecideAfter(
        Guid orderId,
        string decision,
        string? note,
        string? mutationId,
        OrdersActorContext actor,
        CancellationToken ct)
        => DecideReview(
            orderId,
            decision,
            note,
            mutationId,
            actor,
            ForemanHistoryEventKind.AfterPartnerDecided,
            "foreman-after-decision",
            isBefore: false,
            ct);

    private async Task<OrdersUseCaseResult> DecideReview(
        Guid orderId,
        string decision,
        string? note,
        string? mutationId,
        OrdersActorContext actor,
        ForemanHistoryEventKind eventKind,
        string action,
        bool isBefore,
        CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(decision) || !OrderForemanWorkflowWireMapper.TryParseDecision(decision, out var parsedDecision))
            return Validation("decision", "Supported: approved, rejected.");

        var order = await commandStore.LoadOrder(orderId, ct);
        if (order is null)
            return NotFound("ORDER_NOT_FOUND");

        var accessViolation = await EnsureReviewDecisionAccess(order, actor, action, ct);
        if (accessViolation is not null)
            return accessViolation;

        if (!IsInExecution(order))
            return TransitionNotAllowed();

        var normalizedMutationId = NormalizeOptional(mutationId);
        var normalizedDecision = OrderForemanWorkflowWireMapper.ToWire(parsedDecision);
        var normalizedNote = NormalizeOptional(note);
        if (parsedDecision == ForemanDecision.Rejected && string.IsNullOrWhiteSpace(normalizedNote))
            return Validation("note", "Required when decision is rejected.");

        if (!string.IsNullOrWhiteSpace(normalizedMutationId))
        {
            var duplicate = await historyStore.ExistsByMutation(orderId, eventKind, normalizedMutationId, ct);
            if (duplicate)
                return EmptySuccess();
        }

        var workflowState = await commandStore.GetWorkflowState(orderId, ct);
        if (isBefore)
        {
            if (workflowState.BeforeApprovalState == ForemanApprovalState.Approved)
                return EmptySuccess();
            if (workflowState.BeforeStatus != ForemanWorkflowStepStatus.Submitted || workflowState.BeforeApprovalState != ForemanApprovalState.Pending)
                return TransitionNotAllowed();
        }
        else
        {
            if (workflowState.AfterStatus == ForemanWorkflowStepStatus.Confirmed && workflowState.CurrentStep == ForemanWorkflowStep.Done)
                return EmptySuccess();
            if (workflowState.AfterStatus != ForemanWorkflowStepStatus.Submitted)
                return TransitionNotAllowed();
        }

        var occurredAt = DateTimeOffset.UtcNow;
        var historyEntryId = historyStore.Append(
            new ForemanHistoryAppend(
                orderId,
                occurredAt,
                eventKind,
                actor.RoleWire,
                actor.AccountId,
                JsonSerializer.Serialize(new
                {
                    decision = normalizedDecision,
                    note = normalizedNote,
                    mutationId = normalizedMutationId,
                })));

        workflowState = isBefore
            ? OrderForemanWorkflowStateMachine.ApplyBeforeDecision(workflowState, actor.Role, parsedDecision, occurredAt)
            : OrderForemanWorkflowStateMachine.ApplyAfterDecision(workflowState, parsedDecision, occurredAt);
        commandStore.ApplyWorkflowState(orderId, workflowState, occurredAt);
        await commandStore.SaveChanges(ct);

        if (isBefore)
        {
            await actionNotificationPort.NotifyForemanBeforeDecision(orderId, historyEntryId, normalizedDecision, ct);
        }
        else
        {
            await actionNotificationPort.NotifyForemanAfterDecision(orderId, historyEntryId, normalizedDecision, ct);
            if (parsedDecision == ForemanDecision.Approved)
                await actionNotificationPort.NotifyWarehousemanReceiptReady(orderId, historyEntryId, ct);
        }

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

    private async Task<OrdersUseCaseResult?> EnsureReviewDecisionAccess(
        ForemanOrderCommandScope order,
        OrdersActorContext actor,
        string action,
        CancellationToken ct)
    {
        if (actor.Role == OrdersRole.Partner)
        {
            if (order.ClientAccountId != actor.TenantAccountId)
                return TenantScopeViolation(actor, "orders", action);

            if (order.PartnerId != actor.AccountId)
                return PermissionDenied(actor, "orders", action);

            return null;
        }

        if (actor.Role == OrdersRole.Koordynator)
        {
            if (order.ContractorAccountId != actor.TenantAccountId)
                return TenantScopeViolation(actor, "orders", action);

            if (!await commandStore.IsOrderInActorScope(actor, order.OrderId, ct))
                return NotFound("ORDER_NOT_FOUND");

            return null;
        }

        return PermissionDenied(actor, "orders", action);
    }

    private static bool IsMobileForemanRole(OrdersRole role)
        => role is OrdersRole.Podwykonawca or OrdersRole.Pracownik;

    private static bool IsInExecution(ForemanOrderCommandScope order)
        => OrderStatusMapper.TryParse(order.BusinessStatus, out var status)
           && status == OrderStatus.WRealizacji;

    private static OrdersUseCaseResult TransitionNotAllowed()
        => new OrdersUseCaseResult.Conflict(ErrorPayload("VALIDATION_TRANSITION_NOT_ALLOWED"));

    private static OrdersUseCaseResult Conflict(string code)
        => new OrdersUseCaseResult.Conflict(ErrorPayload(code));

    private static OrdersUseCaseResult Validation(string field, string message)
        => new OrdersUseCaseResult.Validation(
            new
            {
                code = "VALIDATION_REQUIRED_FIELD",
                fieldErrors = new[] { new { field, message } },
            });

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

}
