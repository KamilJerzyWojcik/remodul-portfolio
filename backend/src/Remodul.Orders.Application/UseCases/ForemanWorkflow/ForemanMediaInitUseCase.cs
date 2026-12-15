using System.Text.Json;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Application.Workflow;
using Remodul.Orders.Domain.Workflow;
using static Remodul.Orders.Application.UseCases.ForemanWorkflow.ForemanMediaUseCaseResults;

namespace Remodul.Orders.Application.UseCases.ForemanWorkflow;

public sealed class ForemanMediaInitUseCase(
    IOrderForemanCommandStore commandStore,
    IOrderForemanHistoryStore historyStore)
{
    private const int MaxForemanMediaBytes = ForemanMediaLimits.MaxBytes;

    public async Task<OrdersUseCaseResult> InitMedia(
        Guid orderId,
        string clientMediaId,
        string context,
        string? objectId,
        string? shotKey,
        string mime,
        long size,
        string? sha256,
        string? mutationId,
        OrdersActorContext actor,
        CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(clientMediaId))
            return ValidationRequired("clientMediaId");

        if (string.IsNullOrWhiteSpace(context) || !ForemanWorkflowVocabularyWireMapper.TryParseMediaContext(context, out var mediaContext))
            return Validation("context", "Supported: before, during, during_cro, after, issue_towar, issue_scope.");

        ForemanShotKey? parsedShotKey = null;
        if (!string.IsNullOrWhiteSpace(shotKey))
        {
            if (!ForemanWorkflowVocabularyWireMapper.TryParseShotKey(shotKey, out var parsed))
                return Validation("shotKey", "Unsupported shot key.");

            parsedShotKey = parsed;
        }

        if (!ForemanMediaCapturePolicy.IsShotKeyAllowed(mediaContext, parsedShotKey))
        {
            var shotKeyMessage = mediaContext == ForemanMediaContext.During
                ? "Supported: front, left, right, back."
                : "Supported: nameplate, scale_with_cylinder.";
            return Validation("shotKey", shotKeyMessage);
        }

        if (string.IsNullOrWhiteSpace(mime))
            return ValidationRequired("mime");

        if (ForemanMediaContentTypePolicy.IsActiveContentType(mime))
            return Validation("mime", "Active content types are not allowed.");

        if (size <= 0 || size > MaxForemanMediaBytes)
            return Validation("size", $"Size must be between 1 and {MaxForemanMediaBytes} bytes.");

        var order = await commandStore.LoadOrder(orderId, ct);
        if (order is null)
            return NotFound("ORDER_NOT_FOUND");

        var accessViolation = await ForemanMediaAccessPolicy.EnsureMobileForemanAccess(commandStore, order, actor, "foreman-media-init", ct);
        if (accessViolation is not null)
            return accessViolation;

        var workflowState = await commandStore.GetWorkflowState(orderId, ct);
        var normalizedContext = ForemanWorkflowVocabularyWireMapper.ToWire(mediaContext);
        if (ForemanMediaWorkflowPolicy.IsContextLocked(workflowState, mediaContext))
            return TransitionNotAllowed();

        var normalizedMutationId = NormalizeOptional(mutationId);
        if (!string.IsNullOrWhiteSpace(normalizedMutationId))
        {
            var duplicatePayload = await historyStore.FindPayloadByMutation(orderId, ForemanHistoryEventKind.MediaInitRequested, normalizedMutationId, ct);
            if (duplicatePayload is not null)
            {
                var duplicateMediaId = ForemanMediaPayloadReader.ReadString(duplicatePayload, "mediaId");
                return SuccessMedia(duplicateMediaId ?? string.Empty);
            }
        }

        var mediaId = $"media-{Guid.NewGuid():N}";
        Append(orderId, DateTimeOffset.UtcNow, ForemanHistoryEventKind.MediaInitRequested, actor, JsonSerializer.Serialize(new
        {
            mediaId,
            clientMediaId = clientMediaId.Trim(),
            context = normalizedContext,
            objectId = NormalizeOptional(objectId),
            shotKey = parsedShotKey.HasValue ? ForemanWorkflowVocabularyWireMapper.ToWire(parsedShotKey.Value) : null,
            mime = mime.Trim().ToLowerInvariant(),
            size,
            sha256 = string.IsNullOrWhiteSpace(sha256) ? null : sha256.Trim().ToLowerInvariant(),
            mutationId = normalizedMutationId,
        }));

        await commandStore.SaveChanges(ct);
        return SuccessMedia(mediaId);
    }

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
