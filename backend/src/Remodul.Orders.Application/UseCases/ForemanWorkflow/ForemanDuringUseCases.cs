using System.Text.Json;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.Workflow;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Domain.Workflow;
using static Remodul.Orders.Application.UseCases.ForemanWorkflow.ForemanDuringResultFactory;

namespace Remodul.Orders.Application.UseCases.ForemanWorkflow;

public sealed partial class ForemanDuringUseCases(
    IOrderForemanCommandStore commandStore,
    IOrderForemanHistoryStore historyStore,
    IOrderForemanDuringObjectWritePort objectWritePort,
    IOrderForemanDuringTopologyReadPort topologyReadPort,
    IOrderForemanMediaReadPort mediaReadPort,
    IOrderForemanCroGasRequirementReadPort croGasRequirementReadPort,
    IOrderForemanMediaStorage? mediaStorage = null)
{
    private static readonly string DuringMediaContext =
        ForemanWorkflowVocabularyWireMapper.ToWire(ForemanMediaContext.During);

    public async Task<OrdersUseCaseResult> UpsertDuringObject(
        Guid orderId,
        string objectId,
        string name,
        bool isClientWarehouse,
        string? mutationId,
        OrdersActorContext actor,
        CancellationToken ct)
        => await UpsertDuringObject(
            orderId,
            objectId,
            name,
            isClientWarehouse,
            isMissingOnStore: false,
            mutationId,
            actor,
            ct);

    public async Task<OrdersUseCaseResult> UpsertDuringObject(
        Guid orderId,
        string objectId,
        string name,
        bool isClientWarehouse,
        bool isMissingOnStore,
        string? mutationId,
        OrdersActorContext actor,
        CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(objectId))
            return Validation("objectId", "Required.");
        if (string.IsNullOrWhiteSpace(name))
            return Validation("name", "Required.");

        var order = await commandStore.LoadOrder(orderId, ct);
        if (order is null)
            return NotFound("ORDER_NOT_FOUND");

        var accessViolation = await EnsureMobileForemanAccess(order, actor, "foreman-during-object-upsert", ct);
        if (accessViolation is not null)
            return accessViolation;
        if (!IsInExecution(order))
            return TransitionNotAllowed();

        var normalizedMutationId = NormalizeOptional(mutationId);
        if (!string.IsNullOrWhiteSpace(normalizedMutationId)
            && await historyStore.ExistsByMutation(orderId, ForemanHistoryEventKind.DuringObjectUpserted, normalizedMutationId, ct))
            return EmptySuccess();

        var occurredAt = DateTimeOffset.UtcNow;
        await ApplyDuringObjectIdentityMutation(
            orderId,
            order.ContractorAccountId,
            objectId.Trim(),
            name.Trim(),
            isClientWarehouse,
            isMissingOnStore,
            normalizedMutationId,
            actor,
            occurredAt,
            ct);

        await commandStore.SaveChanges(ct);
        return EmptySuccess();
    }

    public async Task<OrdersUseCaseResult> UpsertDuringShot(
        Guid orderId,
        string objectId,
        string shotKey,
        string? clientPhotoId,
        string? mediaId,
        string? mutationId,
        OrdersActorContext actor,
        CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(objectId))
            return Validation("objectId", "Required.");
        if (!ForemanWorkflowVocabularyWireMapper.TryParseShotKey(shotKey, out var parsedShotKey)
            || !ForemanWorkflowVocabularyWireMapper.IsDuringShot(parsedShotKey))
            return Validation("shotKey", "Supported: front, left, right, back.");

        var order = await commandStore.LoadOrder(orderId, ct);
        if (order is null)
            return NotFound("ORDER_NOT_FOUND");

        var accessViolation = await EnsureMobileForemanAccess(order, actor, "foreman-during-shot-upsert", ct);
        if (accessViolation is not null)
            return accessViolation;
        if (!IsInExecution(order))
            return TransitionNotAllowed();

        var normalizedMutationId = NormalizeOptional(mutationId);
        if (!string.IsNullOrWhiteSpace(normalizedMutationId)
            && await historyStore.ExistsByMutation(orderId, ForemanHistoryEventKind.DuringShotUpserted, normalizedMutationId, ct))
            return EmptySuccess();

        var workflowState = await commandStore.GetWorkflowState(orderId, ct);
        if (ForemanMediaWorkflowPolicy.IsContextLocked(workflowState, ForemanMediaContext.During))
            return TransitionNotAllowed();

        var normalizedObjectId = objectId.Trim();
        var normalizedShotKey = ForemanWorkflowVocabularyWireMapper.ToWire(parsedShotKey);
        var activeMedia = await mediaReadPort.LoadActiveCompletedMedia(orderId, ct);
        var resolvedMedia = ForemanMediaReferenceResolver.Resolve(
            activeMedia,
            OrderForemanWorkflowWireContract.Steps.During,
            normalizedObjectId,
            normalizedShotKey,
            clientPhotoId,
            mediaId);
        if (resolvedMedia is null)
            return Conflict("FOREMAN_DURING_SHOT_MEDIA_NOT_READY");

        historyStore.Append(new ForemanHistoryAppend(
            orderId,
            DateTimeOffset.UtcNow,
            ForemanHistoryEventKind.DuringShotUpserted,
            actor.RoleWire,
            actor.AccountId,
            JsonSerializer.Serialize(new
            {
                objectId = normalizedObjectId,
                shotKey = normalizedShotKey,
                clientPhotoId = resolvedMedia.ClientMediaId,
                mediaId = resolvedMedia.MediaId,
                mutationId = normalizedMutationId,
            })));

        await commandStore.SaveChanges(ct);
        return EmptySuccess();
    }

    public async Task<OrdersUseCaseResult> CancelDuringObject(
        Guid orderId,
        string objectId,
        string reason,
        string? mutationId,
        OrdersActorContext actor,
        CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(objectId))
            return Validation("objectId", "Required.");

        var normalizedReason = NormalizeCancellationReason(reason);
        if (normalizedReason is null)
            return Validation("reason", $"Required, {CancellationReasonMinLength}-{CancellationReasonMaxLength} characters, plain text only.");

        var order = await commandStore.LoadOrder(orderId, ct);
        if (order is null)
            return NotFound("ORDER_NOT_FOUND");

        var accessViolation = await EnsureMobileForemanAccess(order, actor, "foreman-during-object-cancel", ct);
        if (accessViolation is not null)
            return accessViolation;
        if (!IsInExecution(order))
            return TransitionNotAllowed();

        var workflowState = await commandStore.GetWorkflowState(orderId, ct);
        if (ForemanMediaWorkflowPolicy.IsContextLocked(workflowState, ForemanMediaContext.During))
            return TransitionNotAllowed();
        if (mediaStorage is null)
            return Conflict("FOREMAN_MEDIA_STORAGE_UNAVAILABLE");

        var normalizedMutationId = NormalizeOptional(mutationId);
        if (!string.IsNullOrWhiteSpace(normalizedMutationId)
            && await historyStore.ExistsByMutation(orderId, ForemanHistoryEventKind.DuringObjectCancelled, normalizedMutationId, ct))
            return EmptySuccess();

        var normalizedObjectId = objectId.Trim();
        var topology = await topologyReadPort.Read(orderId, ct);
        var targetObject = topology.Objects.FirstOrDefault(item => string.Equals(item.ObjectId, normalizedObjectId, StringComparison.Ordinal));
        if (targetObject is null)
            return NotFound("FOREMAN_DURING_OBJECT_NOT_FOUND");

        var activeObjectMedia = (await mediaReadPort.LoadActiveCompletedMedia(orderId, ct))
            .Where(media => string.Equals(media.Context, DuringMediaContext, StringComparison.OrdinalIgnoreCase)
                            && string.Equals(media.ObjectId, normalizedObjectId, StringComparison.Ordinal))
            .ToList();

        if (activeObjectMedia.Any(media => !string.IsNullOrWhiteSpace(media.StoredPath) && !mediaStorage.IsPathWithinRoot(media.StoredPath)))
            return Conflict("FOREMAN_MEDIA_DELETE_UNSAFE_PATH");

        foreach (var media in activeObjectMedia)
        {
            if (!string.IsNullOrWhiteSpace(media.StoredPath))
                await mediaStorage.TryDelete(media.StoredPath, ct);
        }

        var occurredAt = DateTimeOffset.UtcNow;
        foreach (var media in activeObjectMedia)
        {
            AppendMediaArchivedHistory(orderId, media, actor, occurredAt);
        }

        historyStore.Append(new ForemanHistoryAppend(
            orderId,
            occurredAt,
            ForemanHistoryEventKind.DuringObjectCancelled,
            actor.RoleWire,
            actor.AccountId,
            JsonSerializer.Serialize(new
            {
                objectId = normalizedObjectId,
                reason = normalizedReason,
                mutationId = normalizedMutationId,
            })));

        await commandStore.SaveChanges(ct);
        return EmptySuccess();
    }

    public async Task<OrdersUseCaseResult> RestoreDuringObject(
        Guid orderId,
        string objectId,
        string? mutationId,
        OrdersActorContext actor,
        CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(objectId))
            return Validation("objectId", "Required.");

        var order = await commandStore.LoadOrder(orderId, ct);
        if (order is null)
            return NotFound("ORDER_NOT_FOUND");

        var accessViolation = await EnsureMobileForemanAccess(order, actor, "foreman-during-object-restore", ct);
        if (accessViolation is not null)
            return accessViolation;
        if (!IsInExecution(order))
            return TransitionNotAllowed();

        var workflowState = await commandStore.GetWorkflowState(orderId, ct);
        if (ForemanMediaWorkflowPolicy.IsContextLocked(workflowState, ForemanMediaContext.During))
            return TransitionNotAllowed();

        var normalizedMutationId = NormalizeOptional(mutationId);
        if (!string.IsNullOrWhiteSpace(normalizedMutationId)
            && await historyStore.ExistsByMutation(orderId, ForemanHistoryEventKind.DuringObjectCancellationRestored, normalizedMutationId, ct))
            return EmptySuccess();

        var normalizedObjectId = objectId.Trim();
        var topology = await topologyReadPort.Read(orderId, ct);
        var targetObject = topology.Objects.FirstOrDefault(item => string.Equals(item.ObjectId, normalizedObjectId, StringComparison.Ordinal));
        if (targetObject is null)
            return NotFound("FOREMAN_DURING_OBJECT_NOT_FOUND");
        if (targetObject.Cancellation is null)
            return EmptySuccess();

        historyStore.Append(new ForemanHistoryAppend(
            orderId,
            DateTimeOffset.UtcNow,
            ForemanHistoryEventKind.DuringObjectCancellationRestored,
            actor.RoleWire,
            actor.AccountId,
            JsonSerializer.Serialize(new
            {
                objectId = normalizedObjectId,
                mutationId = normalizedMutationId,
            })));

        await commandStore.SaveChanges(ct);
        return EmptySuccess();
    }

    public async Task<OrdersUseCaseResult> CompleteDuring(
        Guid orderId,
        IReadOnlyList<ForemanDuringObjectSnapshotDto> objects,
        ForemanCroGasSnapshotDto? croGas,
        string? mutationId,
        OrdersActorContext actor,
        CancellationToken ct)
    {
        var order = await commandStore.LoadOrder(orderId, ct);
        if (order is null)
            return NotFound("ORDER_NOT_FOUND");

        var accessViolation = await EnsureMobileForemanAccess(order, actor, "foreman-during-complete", ct);
        if (accessViolation is not null)
            return accessViolation;
        if (!IsInExecution(order))
            return TransitionNotAllowed();

        var workflowState = await commandStore.GetWorkflowState(orderId, ct);
        if (workflowState.BeforeStatus != ForemanWorkflowStepStatus.Confirmed)
            return TransitionNotAllowed();
        if (workflowState.DuringStatus == ForemanWorkflowStepStatus.Confirmed
            && workflowState.CurrentStep is ForemanWorkflowStep.After or ForemanWorkflowStep.Done)
            return EmptySuccess();

        var normalizedMutationId = NormalizeOptional(mutationId);
        if (!string.IsNullOrWhiteSpace(normalizedMutationId)
            && await historyStore.ExistsByMutation(orderId, ForemanHistoryEventKind.DuringCompleted, normalizedMutationId, ct))
            return EmptySuccess();

        var activeMedia = await mediaReadPort.LoadActiveCompletedMedia(orderId, ct);
        var normalizedCroGas = ForemanCroGasSnapshotPolicy.Normalize(croGas);
        var validationError = ForemanDuringSnapshotValidationPolicy.ValidateDuringCompletion(
            objects,
            normalizedCroGas,
            await topologyReadPort.Read(orderId, ct),
            activeMedia,
            await croGasRequirementReadPort.IsCroGasRequired(orderId, ct));
        if (validationError is not null)
            return Conflict(validationError);

        var occurredAt = DateTimeOffset.UtcNow;
        historyStore.Append(new ForemanHistoryAppend(
            orderId,
            occurredAt,
            ForemanHistoryEventKind.DuringCompleted,
            actor.RoleWire,
            actor.AccountId,
            JsonSerializer.Serialize(new
            {
                completedBy = actor.RoleWire,
                objects = BuildDuringSnapshotPayload(objects),
                croGas = ForemanCroGasSnapshotPolicy.BuildPayload(normalizedCroGas),
                mutationId = normalizedMutationId,
            })));

        workflowState = OrderForemanWorkflowStateMachine.ApplyDuringCompleted(workflowState, occurredAt);
        commandStore.ApplyWorkflowState(orderId, workflowState, occurredAt);
        await commandStore.SaveChanges(ct);
        return EmptySuccess();
    }

    internal async Task ApplyDuringObjectIdentityMutation(
        Guid orderId,
        Guid contractorAccountId,
        string objectId,
        string name,
        bool isClientWarehouse,
        bool isMissingOnStore,
        string? mutationId,
        OrdersActorContext actor,
        DateTimeOffset occurredAt,
        CancellationToken ct)
    {
        var warehouseObjectId = await objectWritePort.ResolveWarehouseObjectId(orderId, objectId, ct);
        var createdByRole = await ResolveCreatedByRole(orderId, contractorAccountId, warehouseObjectId, objectId, ct);
        if (isClientWarehouse)
        {
            var resolvedWarehouseObjectId = warehouseObjectId
                ?? (Guid.TryParse(objectId, out var parsedObjectId) ? parsedObjectId : Guid.NewGuid());
            await objectWritePort.UpsertClientWarehouseObject(
                orderId,
                contractorAccountId,
                resolvedWarehouseObjectId,
                objectId,
                name,
                createdByRole,
                occurredAt,
                ct);
            AppendDuringObjectUpsertHistory(orderId, objectId, name, true, isMissingOnStore, resolvedWarehouseObjectId, createdByRole, mutationId, actor, occurredAt);
            return;
        }

        if (warehouseObjectId.HasValue)
        {
            await objectWritePort.MarkClientWarehouseObjectAsRegular(orderId, contractorAccountId, warehouseObjectId.Value, ct);
        }

        AppendDuringObjectUpsertHistory(orderId, objectId, name, false, isMissingOnStore, warehouseObjectId, createdByRole, mutationId, actor, occurredAt);
    }

    private void AppendDuringObjectUpsertHistory(
        Guid orderId,
        string objectId,
        string name,
        bool isClientWarehouse,
        bool isMissingOnStore,
        Guid? warehouseObjectId,
        string createdByRole,
        string? mutationId,
        OrdersActorContext actor,
        DateTimeOffset occurredAt)
        => historyStore.Append(new ForemanHistoryAppend(
            orderId,
            occurredAt,
            ForemanHistoryEventKind.DuringObjectUpserted,
            actor.RoleWire,
            actor.AccountId,
            JsonSerializer.Serialize(new
            {
                objectId,
                name,
                isClientWarehouse,
                isMissingOnStore,
                warehouseObjectId = warehouseObjectId?.ToString(),
                createdByRole,
                mutationId = NormalizeOptional(mutationId),
            })));

    private static List<object> BuildDuringSnapshotPayload(IReadOnlyList<ForemanDuringObjectSnapshotDto> objects)
        => objects
            .Select(
                item => (object)new
                {
                    objectId = item.ObjectId,
                    front = new { item.Front.ClientPhotoId, item.Front.MediaId },
                    left = new { item.Left.ClientPhotoId, item.Left.MediaId },
                    right = new { item.Right.ClientPhotoId, item.Right.MediaId },
                    back = new { item.Back.ClientPhotoId, item.Back.MediaId },
                    extraPhotos = item.ExtraPhotos.Select(extra => new { extra.ClientPhotoId, extra.MediaId }).ToList(),
                    isMissingOnStore = item.IsMissingOnStore,
                    completionMode = item.CompletionMode,
                    cancellationReason = item.CancellationReason,
                })
            .ToList();

    private void AppendMediaArchivedHistory(
        Guid orderId,
        ForemanCompletedMediaSnapshot media,
        OrdersActorContext actor,
        DateTimeOffset occurredAt)
        => historyStore.Append(new ForemanHistoryAppend(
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
                reason = ForemanWorkflowVocabularyWireMapper.ToWire(ForemanArchiveReason.Deleted),
                replacementMediaId = (string?)null,
                mutationId = (string?)null,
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

    private static OrdersUseCaseResult EmptySuccess()
        => new OrdersUseCaseResult.Success(new { });

    private static string? NormalizeOptional(string? value)
        => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}
