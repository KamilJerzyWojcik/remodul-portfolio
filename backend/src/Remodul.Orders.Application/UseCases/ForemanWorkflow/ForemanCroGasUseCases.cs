using System.Text.Json;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.Workflow;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Application.UseCases.ForemanWorkflow;

public sealed class ForemanCroGasUseCases(
    IOrderForemanCommandStore commandStore,
    IOrderForemanHistoryStore historyStore,
    IOrderForemanMediaReadPort mediaReadPort,
    IOrderForemanCroGasRequirementReadPort croGasRequirementReadPort)
{
    public async Task<OrdersUseCaseResult> SaveDuringCroGas(
        Guid orderId,
        ForemanCroGasSnapshotDto croGas,
        string? mutationId,
        OrdersActorContext actor,
        CancellationToken ct)
    {
        var order = await commandStore.LoadOrder(orderId, ct);
        if (order is null)
            return NotFound("ORDER_NOT_FOUND");

        var accessViolation = await EnsureMobileForemanAccess(order, actor, "foreman-during-cro-save", ct);
        if (accessViolation is not null)
            return accessViolation;
        if (!IsInExecution(order))
            return TransitionNotAllowed();

        var workflowState = await commandStore.GetWorkflowState(orderId, ct);
        if (workflowState.BeforeStatus != ForemanWorkflowStepStatus.Confirmed)
            return TransitionNotAllowed();

        var normalizedMutationId = NormalizeOptional(mutationId);
        if (!string.IsNullOrWhiteSpace(normalizedMutationId)
            && await historyStore.ExistsByMutation(orderId, ForemanHistoryEventKind.DuringCroGasSaved, normalizedMutationId, ct))
            return EmptySuccess();

        var normalizedCroGas = ForemanCroGasSnapshotPolicy.Normalize(croGas);
        var activeMedia = await mediaReadPort.LoadActiveCompletedMedia(orderId, ct);
        var validationError = ForemanDuringSnapshotValidationPolicy.ValidateCroGasSave(
            normalizedCroGas,
            activeMedia,
            await croGasRequirementReadPort.IsCroGasRequired(orderId, ct));
        if (validationError is not null)
            return Conflict(validationError);

        if (normalizedCroGas is null)
            return EmptySuccess();

        historyStore.Append(new ForemanHistoryAppend(
            orderId,
            DateTimeOffset.UtcNow,
            ForemanHistoryEventKind.DuringCroGasSaved,
            actor.RoleWire,
            actor.AccountId,
            JsonSerializer.Serialize(new
            {
                savedBy = actor.RoleWire,
                mode = normalizedCroGas.Mode,
                quantityKg = normalizedCroGas.QuantityKg,
                nameplate = ForemanCroGasSnapshotPolicy.BuildPhotoPayload(normalizedCroGas.Nameplate),
                scaleWithCylinder = ForemanCroGasSnapshotPolicy.BuildPhotoPayload(normalizedCroGas.ScaleWithCylinder),
                mutationId = normalizedMutationId,
            })));

        await commandStore.SaveChanges(ct);
        return EmptySuccess();
    }

    public async Task<OrdersUseCaseResult> ClearDuringCroGas(
        Guid orderId,
        string? mutationId,
        OrdersActorContext actor,
        CancellationToken ct)
    {
        var order = await commandStore.LoadOrder(orderId, ct);
        if (order is null)
            return NotFound("ORDER_NOT_FOUND");

        var accessViolation = await EnsureMobileForemanAccess(order, actor, "foreman-during-cro-clear", ct);
        if (accessViolation is not null)
            return accessViolation;
        if (!IsInExecution(order))
            return TransitionNotAllowed();

        var workflowState = await commandStore.GetWorkflowState(orderId, ct);
        if (workflowState.BeforeStatus != ForemanWorkflowStepStatus.Confirmed)
            return TransitionNotAllowed();

        var normalizedMutationId = NormalizeOptional(mutationId);
        if (!string.IsNullOrWhiteSpace(normalizedMutationId)
            && await historyStore.ExistsByMutation(orderId, ForemanHistoryEventKind.DuringCroGasCleared, normalizedMutationId, ct))
            return EmptySuccess();

        var occurredAt = DateTimeOffset.UtcNow;
        await ArchiveActiveCroGasMedia(orderId, normalizedMutationId, actor, occurredAt, ct);
        AppendDuringCroGasClearedHistory(orderId, normalizedMutationId, actor, occurredAt);
        await commandStore.SaveChanges(ct);
        return EmptySuccess();
    }

    internal async Task ArchiveActiveCroGasMedia(
        Guid orderId,
        string? mutationId,
        OrdersActorContext actor,
        DateTimeOffset occurredAt,
        CancellationToken ct)
    {
        var duringCroContext = ForemanWorkflowVocabularyWireMapper.ToWire(ForemanMediaContext.DuringCro);
        var deletedReason = ForemanWorkflowVocabularyWireMapper.ToWire(ForemanArchiveReason.Deleted);
        var activeCroMedia = (await mediaReadPort.LoadActiveCompletedMedia(orderId, ct))
            .Where(item => string.Equals(item.Context, duringCroContext, StringComparison.OrdinalIgnoreCase))
            .OrderBy(item => item.MediaId, StringComparer.Ordinal)
            .ToList();

        foreach (var media in activeCroMedia)
        {
            historyStore.Append(new ForemanHistoryAppend(
                orderId,
                occurredAt,
                ForemanHistoryEventKind.MediaArchived,
                actor.RoleWire,
                actor.AccountId,
                JsonSerializer.Serialize(new
                {
                    mediaId = media.MediaId,
                    context = media.Context,
                    objectId = media.ObjectId,
                    shotKey = media.ShotKey,
                    clientMediaId = media.ClientMediaId,
                    reason = deletedReason,
                    replacementMediaId = (string?)null,
                    mutationId = NormalizeOptional(mutationId),
                })));
        }
    }

    internal void AppendDuringCroGasClearedHistory(
        Guid orderId,
        string? mutationId,
        OrdersActorContext actor,
        DateTimeOffset occurredAt)
        => historyStore.Append(new ForemanHistoryAppend(
            orderId,
            occurredAt,
            ForemanHistoryEventKind.DuringCroGasCleared,
            actor.RoleWire,
            actor.AccountId,
            JsonSerializer.Serialize(new
            {
                clearedBy = actor.RoleWire,
                mode = ForemanWorkflowVocabularyWireMapper.ToWire(ForemanCroGasMode.DeferredToCoordinator),
                mutationId = NormalizeOptional(mutationId),
            })));

    internal void AppendDuringCroGasSavedHistory(
        Guid orderId,
        string mode,
        string? quantityKg,
        ForemanCroGasPhotoSnapshotDto? nameplate,
        ForemanCroGasPhotoSnapshotDto? scaleWithCylinder,
        string? mutationId,
        OrdersActorContext actor,
        DateTimeOffset occurredAt)
        => historyStore.Append(new ForemanHistoryAppend(
            orderId,
            occurredAt,
            ForemanHistoryEventKind.DuringCroGasSaved,
            actor.RoleWire,
            actor.AccountId,
            JsonSerializer.Serialize(new
            {
                savedBy = actor.RoleWire,
                mode = mode.Trim().ToLowerInvariant(),
                quantityKg = NormalizeOptional(quantityKg),
                nameplate = ForemanCroGasSnapshotPolicy.BuildPhotoPayload(NormalizePhoto(nameplate)),
                scaleWithCylinder = ForemanCroGasSnapshotPolicy.BuildPhotoPayload(NormalizePhoto(scaleWithCylinder)),
                mutationId = NormalizeOptional(mutationId),
            })));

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

    private static OrdersUseCaseResult TransitionNotAllowed()
        => Conflict("VALIDATION_TRANSITION_NOT_ALLOWED");

    private static OrdersUseCaseResult Conflict(string code)
        => new OrdersUseCaseResult.Conflict(ErrorPayload(code));

    private static OrdersUseCaseResult PermissionDenied(OrdersActorContext actor, string resource, string action)
        => new OrdersUseCaseResult.Forbidden(AccessErrorPayload("PERMISSION_DENIED", actor, resource, action));

    private static OrdersUseCaseResult TenantScopeViolation(OrdersActorContext actor, string resource, string action)
        => new OrdersUseCaseResult.TenantScopeViolation(AccessErrorPayload("TENANT_SCOPE_VIOLATION", actor, resource, action));

    private static OrdersUseCaseResult NotFound(string code)
        => new OrdersUseCaseResult.NotFound(ErrorPayload(code));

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

    private static string? NormalizeOptional(string? value)
        => string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    private static ForemanCroGasPhotoSnapshotDto? NormalizePhoto(ForemanCroGasPhotoSnapshotDto? photo)
    {
        if (photo is null)
            return null;

        var clientPhotoId = NormalizeOptional(photo.ClientPhotoId);
        var mediaId = NormalizeOptional(photo.MediaId);
        return clientPhotoId is null && mediaId is null
            ? null
            : new ForemanCroGasPhotoSnapshotDto(clientPhotoId, mediaId);
    }
}
