using System.Text.Json;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Domain.Workflow;
using static Remodul.Orders.Application.UseCases.ForemanWorkflow.ForemanDuringResultFactory;

namespace Remodul.Orders.Application.UseCases.ForemanWorkflow;

public sealed partial class ForemanDuringUseCases
{
    public async Task<OrdersUseCaseResult> DeleteDuringObject(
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

        var accessViolation = await EnsureMobileForemanAccess(order, actor, "foreman-during-object-delete", ct);
        if (accessViolation is not null)
            return accessViolation;
        if (!IsInExecution(order))
            return TransitionNotAllowed();

        var workflowState = await commandStore.GetWorkflowState(orderId, ct);
        if (ForemanMediaWorkflowPolicy.IsContextLocked(workflowState, ForemanMediaContext.During))
            return TransitionNotAllowed();

        var normalizedMutationId = NormalizeOptional(mutationId);
        if (!string.IsNullOrWhiteSpace(normalizedMutationId)
            && await historyStore.ExistsByMutation(orderId, ForemanHistoryEventKind.DuringObjectDeleted, normalizedMutationId, ct))
            return EmptySuccess();

        var normalizedObjectId = objectId.Trim();
        var topology = await topologyReadPort.Read(orderId, ct);
        var targetObject = topology.Objects.FirstOrDefault(item => string.Equals(item.ObjectId, normalizedObjectId, StringComparison.Ordinal));
        if (targetObject is null)
            return NotFound("FOREMAN_DURING_OBJECT_NOT_FOUND");

        if (!string.Equals(targetObject.CreatedByRole, "foreman", StringComparison.OrdinalIgnoreCase))
            return Conflict("FOREMAN_DURING_OBJECT_NOT_OWNED");

        var occurredAt = DateTimeOffset.UtcNow;
        var activeObjectMedia = (await mediaReadPort.LoadActiveCompletedMedia(orderId, ct))
            .Where(media => string.Equals(media.Context, DuringMediaContext, StringComparison.OrdinalIgnoreCase)
                            && string.Equals(media.ObjectId, normalizedObjectId, StringComparison.Ordinal))
            .ToList();

        if (mediaStorage is not null
            && activeObjectMedia.Any(media => !string.IsNullOrWhiteSpace(media.StoredPath) && !mediaStorage.IsPathWithinRoot(media.StoredPath)))
            return Conflict("FOREMAN_MEDIA_DELETE_UNSAFE_PATH");

        if (mediaStorage is not null)
        {
            foreach (var media in activeObjectMedia)
            {
                if (!string.IsNullOrWhiteSpace(media.StoredPath))
                    await mediaStorage.TryDelete(media.StoredPath, ct);
            }
            foreach (var media in activeObjectMedia)
            {
                AppendMediaArchivedHistory(orderId, media, actor, occurredAt);
            }
        }

        if (targetObject.WarehouseObjectId.HasValue)
        {
            await objectWritePort.DeleteClientWarehouseObject(
                orderId,
                order.ContractorAccountId,
                targetObject.WarehouseObjectId.Value,
                ct);
        }

        historyStore.Append(new ForemanHistoryAppend(
            orderId,
            occurredAt,
            ForemanHistoryEventKind.DuringObjectDeleted,
            actor.RoleWire,
            actor.AccountId,
            JsonSerializer.Serialize(new
            {
                objectId = normalizedObjectId,
                warehouseObjectId = targetObject.WarehouseObjectId?.ToString(),
                mutationId = normalizedMutationId,
            })));

        await commandStore.SaveChanges(ct);
        return EmptySuccess();
    }
}
