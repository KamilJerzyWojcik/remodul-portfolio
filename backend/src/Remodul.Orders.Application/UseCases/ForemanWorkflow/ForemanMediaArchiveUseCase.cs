using System.Text.Json;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Application.Workflow;
using Remodul.Orders.Domain.Workflow;
using static Remodul.Orders.Application.UseCases.ForemanWorkflow.ForemanMediaUseCaseResults;

namespace Remodul.Orders.Application.UseCases.ForemanWorkflow;

public sealed class ForemanMediaArchiveUseCase(
    IOrderForemanCommandStore commandStore,
    IOrderForemanHistoryStore historyStore,
    IOrderForemanMediaReadPort mediaReadPort)
{
    public async Task<OrdersUseCaseResult> ArchiveMedia(
        Guid orderId,
        string mediaId,
        string reason,
        string? replacementMediaId,
        string? mutationId,
        OrdersActorContext actor,
        CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(mediaId))
            return ValidationRequired("mediaId");

        if (string.IsNullOrWhiteSpace(reason) || !ForemanWorkflowVocabularyWireMapper.TryParseArchiveReason(reason, out var parsedReason))
            return Validation("reason", "Supported: deleted, replaced.");

        var order = await commandStore.LoadOrder(orderId, ct);
        if (order is null)
            return NotFound("ORDER_NOT_FOUND");

        var accessViolation = await ForemanMediaAccessPolicy.EnsureMobileForemanAccess(commandStore, order, actor, "foreman-media-archive", ct);
        if (accessViolation is not null)
            return accessViolation;

        var normalizedMediaId = mediaId.Trim();
        var normalizedMutationId = NormalizeOptional(mutationId);
        if (!string.IsNullOrWhiteSpace(normalizedMutationId)
            && await historyStore.ExistsByMutation(orderId, ForemanHistoryEventKind.MediaArchived, normalizedMutationId, ct))
            return SuccessMedia(normalizedMediaId);

        var activeCompletedMedia = await mediaReadPort.LoadActiveCompletedMedia(orderId, ct);
        var targetMedia = activeCompletedMedia.FirstOrDefault(item => string.Equals(item.MediaId, normalizedMediaId, StringComparison.Ordinal));
        if (targetMedia is null)
            return NotFound("FOREMAN_MEDIA_NOT_FOUND");

        var workflowState = await commandStore.GetWorkflowState(orderId, ct);
        if (IsContextLocked(workflowState, targetMedia.Context))
            return TransitionNotAllowed();

        var occurredAt = DateTimeOffset.UtcNow;
        Append(orderId, occurredAt, ForemanHistoryEventKind.MediaArchived, actor, JsonSerializer.Serialize(new
        {
            mediaId = normalizedMediaId,
            context = targetMedia.Context,
            objectId = targetMedia.ObjectId,
            shotKey = targetMedia.ShotKey,
            clientMediaId = targetMedia.ClientMediaId,
            reason = ForemanWorkflowVocabularyWireMapper.ToWire(parsedReason),
            replacementMediaId = NormalizeOptional(replacementMediaId),
            mutationId = normalizedMutationId,
        }));

        workflowState = ApplyMediaArchivedState(workflowState, targetMedia.Context, activeCompletedMedia, normalizedMediaId, occurredAt);
        commandStore.ApplyWorkflowState(orderId, workflowState, occurredAt);
        await commandStore.SaveChanges(ct);
        return SuccessMedia(normalizedMediaId);
    }

    public async Task<OrdersUseCaseResult> UpdateMediaTags(
        Guid orderId,
        string mediaId,
        string? mutationId,
        string? tagKind,
        string? tagValue,
        IReadOnlyList<ForemanPhotoTagDto> additionalTags,
        OrdersActorContext actor,
        CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(mediaId))
            return ValidationRequired("mediaId");

        var order = await commandStore.LoadOrder(orderId, ct);
        if (order is null)
            return NotFound("ORDER_NOT_FOUND");

        var accessViolation = await ForemanMediaAccessPolicy.EnsureMobileForemanAccess(commandStore, order, actor, "foreman-media-retag", ct);
        if (accessViolation is not null)
            return accessViolation;

        var normalizedMediaId = mediaId.Trim();
        if (!ForemanMediaTagPolicy.TryNormalize(tagKind, tagValue, additionalTags, out var tags, out var validation))
            return validation!;

        var normalizedMutationId = NormalizeOptional(mutationId);
        if (!string.IsNullOrWhiteSpace(normalizedMutationId)
            && await historyStore.ExistsByMutation(orderId, ForemanHistoryEventKind.MediaTagsUpdated, normalizedMutationId, ct))
            return SuccessMedia(normalizedMediaId);

        var activeCompletedMedia = await mediaReadPort.LoadActiveCompletedMedia(orderId, ct);
        var targetMedia = activeCompletedMedia.FirstOrDefault(item => string.Equals(item.MediaId, normalizedMediaId, StringComparison.Ordinal));
        if (targetMedia is null)
            return NotFound("FOREMAN_MEDIA_NOT_FOUND");

        var workflowState = await commandStore.GetWorkflowState(orderId, ct);
        if (IsContextLocked(workflowState, targetMedia.Context))
            return TransitionNotAllowed();

        Append(orderId, DateTimeOffset.UtcNow, ForemanHistoryEventKind.MediaTagsUpdated, actor, JsonSerializer.Serialize(new
        {
            mediaId = normalizedMediaId,
            context = targetMedia.Context,
            objectId = targetMedia.ObjectId,
            shotKey = targetMedia.ShotKey,
            clientMediaId = targetMedia.ClientMediaId,
            tagKind = tags.TagKind,
            tagValue = tags.TagValue,
            additionalTags = tags.AdditionalTags,
            mutationId = normalizedMutationId,
        }));

        await commandStore.SaveChanges(ct);
        return SuccessMedia(normalizedMediaId);
    }

    private static OrderForemanWorkflowState ApplyMediaArchivedState(
        OrderForemanWorkflowState workflowState,
        string mediaContext,
        IReadOnlyList<ForemanCompletedMediaSnapshot> activeCompletedMedia,
        string archivedMediaId,
        DateTimeOffset occurredAt)
    {
        if (!ForemanWorkflowVocabularyWireMapper.TryParseMediaContext(mediaContext, out var context))
            return workflowState;

        if (context == ForemanMediaContext.Before)
        {
            var remainingActiveCount = activeCompletedMedia.Count(
                item => string.Equals(item.Context, ForemanWorkflowVocabularyWireMapper.ToWire(ForemanMediaContext.Before), StringComparison.OrdinalIgnoreCase)
                        && !string.Equals(item.MediaId, archivedMediaId, StringComparison.Ordinal));
            return OrderForemanWorkflowStateMachine.ApplyBeforeMediaArchived(workflowState, remainingActiveCount, occurredAt);
        }

        if (context == ForemanMediaContext.After)
        {
            var remainingActiveCount = activeCompletedMedia.Count(
                item => string.Equals(item.Context, ForemanWorkflowVocabularyWireMapper.ToWire(ForemanMediaContext.After), StringComparison.OrdinalIgnoreCase)
                        && !string.Equals(item.MediaId, archivedMediaId, StringComparison.Ordinal));
            return OrderForemanWorkflowStateMachine.ApplyAfterMediaArchived(workflowState, remainingActiveCount, occurredAt);
        }

        return workflowState;
    }

    private static bool IsContextLocked(OrderForemanWorkflowState workflowState, string? mediaContext)
        => ForemanWorkflowVocabularyWireMapper.TryParseMediaContext(mediaContext, out var context)
           && ForemanMediaWorkflowPolicy.IsContextLocked(workflowState, context);

    private Guid Append(
        Guid orderId,
        DateTimeOffset occurredAt,
        ForemanHistoryEventKind eventKind,
        OrdersActorContext actor,
        string? payloadJson)
        => historyStore.Append(new ForemanHistoryAppend(
            orderId,
            occurredAt,
            eventKind,
            actor.RoleWire,
            actor.AccountId,
            payloadJson));

    private static string? NormalizeOptional(string? value)
        => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}
