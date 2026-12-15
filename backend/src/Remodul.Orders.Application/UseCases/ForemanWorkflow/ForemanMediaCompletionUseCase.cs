using System.Text.Json;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Application.Workflow;
using Remodul.Orders.Domain.Workflow;
using static Remodul.Orders.Application.UseCases.ForemanWorkflow.ForemanMediaUseCaseResults;

namespace Remodul.Orders.Application.UseCases.ForemanWorkflow;

public sealed class ForemanMediaCompletionUseCase(
    IOrderForemanCommandStore commandStore,
    IOrderForemanHistoryStore historyStore,
    IOrderForemanMediaReadPort mediaReadPort)
{
    public async Task<OrdersUseCaseResult> CompleteMedia(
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

        var accessViolation = await ForemanMediaAccessPolicy.EnsureMobileForemanAccess(commandStore, order, actor, "foreman-media-complete", ct);
        if (accessViolation is not null)
            return accessViolation;

        var normalizedMediaId = mediaId.Trim();
        var initPayload = await historyStore.FindLatestPayloadByMediaId(orderId, ForemanHistoryEventKind.MediaInitRequested, normalizedMediaId, ct);
        if (initPayload is null)
            return NotFound("FOREMAN_MEDIA_NOT_FOUND");

        var uploadPayload = await historyStore.FindLatestPayloadByMediaId(orderId, ForemanHistoryEventKind.MediaContentUploaded, normalizedMediaId, ct);
        if (uploadPayload is null)
            return Conflict("FOREMAN_MEDIA_CONTENT_MISSING");

        if (!ForemanMediaTagPolicy.TryNormalize(tagKind, tagValue, additionalTags, out var tags, out var validation))
            return validation!;

        var normalizedMutationId = NormalizeOptional(mutationId);
        if (!string.IsNullOrWhiteSpace(normalizedMutationId)
            && await historyStore.ExistsByMutation(orderId, ForemanHistoryEventKind.MediaCompleted, normalizedMutationId, ct))
            return SuccessMedia(normalizedMediaId);

        if (await historyStore.ExistsByMediaId(orderId, ForemanHistoryEventKind.MediaCompleted, normalizedMediaId, ct))
            return SuccessMedia(normalizedMediaId);

        var occurredAt = DateTimeOffset.UtcNow;
        var workflowState = await commandStore.GetWorkflowState(orderId, ct);
        var mediaContext = ForemanMediaPayloadReader.ReadString(initPayload, "context");
        if (IsContextLocked(workflowState, mediaContext))
            return TransitionNotAllowed();

        Append(orderId, occurredAt, ForemanHistoryEventKind.MediaCompleted, actor, ForemanMediaCompletedPayloadBuilder.Build(normalizedMediaId, initPayload, uploadPayload, tags, normalizedMutationId));

        workflowState = ApplyMediaCompletedState(workflowState, mediaContext, occurredAt);
        commandStore.ApplyWorkflowState(orderId, workflowState, occurredAt);
        await commandStore.SaveChanges(ct);
        return SuccessMedia(normalizedMediaId);
    }

    public async Task<OrdersUseCaseResult> CompleteMediaReplacement(
        Guid orderId,
        string mediaId,
        string replacementMediaId,
        string? mutationId,
        string? tagKind,
        string? tagValue,
        IReadOnlyList<ForemanPhotoTagDto> additionalTags,
        OrdersActorContext actor,
        CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(mediaId))
            return ValidationRequired("mediaId");

        if (string.IsNullOrWhiteSpace(replacementMediaId))
            return ValidationRequired("replacementMediaId");

        var order = await commandStore.LoadOrder(orderId, ct);
        if (order is null)
            return NotFound("ORDER_NOT_FOUND");

        var accessViolation = await ForemanMediaAccessPolicy.EnsureMobileForemanAccess(commandStore, order, actor, "foreman-media-complete-replacement", ct);
        if (accessViolation is not null)
            return accessViolation;

        var normalizedMediaId = mediaId.Trim();
        var normalizedReplacementMediaId = replacementMediaId.Trim();
        var initPayload = await historyStore.FindLatestPayloadByMediaId(orderId, ForemanHistoryEventKind.MediaInitRequested, normalizedMediaId, ct);
        if (initPayload is null)
            return NotFound("FOREMAN_MEDIA_NOT_FOUND");

        var uploadPayload = await historyStore.FindLatestPayloadByMediaId(orderId, ForemanHistoryEventKind.MediaContentUploaded, normalizedMediaId, ct);
        if (uploadPayload is null)
            return Conflict("FOREMAN_MEDIA_CONTENT_MISSING");

        if (!ForemanMediaTagPolicy.TryNormalize(tagKind, tagValue, additionalTags, out var tags, out var validation))
            return validation!;

        var normalizedMutationId = NormalizeOptional(mutationId);
        if (!string.IsNullOrWhiteSpace(normalizedMutationId)
            && await historyStore.ExistsByMutation(orderId, ForemanHistoryEventKind.MediaReplacementCompleted, normalizedMutationId, ct))
            return SuccessMedia(normalizedMediaId);

        var mediaContext = ForemanMediaReplacementPolicy.NormalizeEvidenceReplacementContext(ForemanMediaPayloadReader.ReadString(initPayload, "context"));
        if (mediaContext is null)
            return Conflict("FOREMAN_MEDIA_REPLACEMENT_CONTEXT_MISMATCH");

        var workflowState = await commandStore.GetWorkflowState(orderId, ct);
        if (ForemanMediaWorkflowPolicy.IsContextLocked(workflowState, mediaContext.Value))
            return TransitionNotAllowed();

        var normalizedReplacementContext = ForemanWorkflowVocabularyWireMapper.ToWire(mediaContext.Value);
        var activeCompletedMedia = await mediaReadPort.LoadActiveCompletedMedia(orderId, ct);
        var targetMedia = activeCompletedMedia.FirstOrDefault(
            item => string.Equals(item.MediaId, normalizedReplacementMediaId, StringComparison.Ordinal)
                    && string.Equals(item.Context, normalizedReplacementContext, StringComparison.OrdinalIgnoreCase));
        if (targetMedia is null)
            return NotFound("FOREMAN_MEDIA_NOT_FOUND");

        if (IsContextLocked(workflowState, targetMedia.Context))
            return TransitionNotAllowed();

        var occurredAt = DateTimeOffset.UtcNow;
        Append(orderId, occurredAt, ForemanHistoryEventKind.MediaCompleted, actor, ForemanMediaCompletedPayloadBuilder.Build(normalizedMediaId, initPayload, uploadPayload, tags, normalizedMutationId, normalizedReplacementContext));
        Append(orderId, occurredAt, ForemanHistoryEventKind.MediaArchived, actor, JsonSerializer.Serialize(new
        {
            mediaId = normalizedReplacementMediaId,
            context = targetMedia.Context,
            objectId = targetMedia.ObjectId,
            shotKey = targetMedia.ShotKey,
            clientMediaId = targetMedia.ClientMediaId,
            reason = ForemanWorkflowVocabularyWireMapper.ToWire(ForemanArchiveReason.Replaced),
            replacementMediaId = normalizedMediaId,
            mutationId = normalizedMutationId,
        }));
        Append(orderId, occurredAt, ForemanHistoryEventKind.MediaReplacementCompleted, actor, JsonSerializer.Serialize(new
        {
            mediaId = normalizedMediaId,
            replacementMediaId = normalizedReplacementMediaId,
            mutationId = normalizedMutationId,
        }));

        workflowState = ForemanMediaReplacementPolicy.ApplyWorkflowState(workflowState, mediaContext.Value, activeCompletedMedia, normalizedReplacementMediaId, occurredAt);
        commandStore.ApplyWorkflowState(orderId, workflowState, occurredAt);
        await commandStore.SaveChanges(ct);
        return SuccessMedia(normalizedMediaId);
    }

    private static OrderForemanWorkflowState ApplyMediaCompletedState(
        OrderForemanWorkflowState workflowState,
        string? mediaContext,
        DateTimeOffset occurredAt)
    {
        if (!ForemanWorkflowVocabularyWireMapper.TryParseMediaContext(mediaContext, out var context))
            return workflowState;

        return context switch
        {
            ForemanMediaContext.Before => OrderForemanWorkflowStateMachine.ApplyBeforeMediaCompleted(workflowState, occurredAt),
            ForemanMediaContext.After => OrderForemanWorkflowStateMachine.ApplyAfterMediaCompleted(workflowState, occurredAt),
            _ => workflowState,
        };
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
