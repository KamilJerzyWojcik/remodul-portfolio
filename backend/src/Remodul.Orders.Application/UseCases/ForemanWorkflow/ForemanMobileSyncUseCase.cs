using System.Text.Json;
using System.Text.Json.Nodes;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Application.Workflow;
using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Application.UseCases.ForemanWorkflow;

public sealed class ForemanMobileSyncUseCase(
    IOrderForemanCommandStore commandStore,
    IOrderForemanHistoryStore historyStore,
    ForemanDuringUseCases duringUseCases,
    ForemanCroGasUseCases croGasUseCases)
{
    public async Task<OrdersUseCaseResult> ProcessBatch(
        IReadOnlyList<MobileSyncBatchMutation> mutations,
        OrdersActorContext actor,
        CancellationToken ct)
    {
        if (!IsMobileForemanRole(actor.Role))
            return PermissionDenied(actor, "orders", "mobile-sync-batch");

        if (mutations.Count > 100)
            return new OrdersUseCaseResult.Validation(new
            {
                code = "VALIDATION_REQUIRED_FIELD",
                fieldErrors = new[] { new { field = "mutations", message = "Maximum 100 mutations per batch." } },
            });

        var results = new List<MobileSyncBatchMutationResult>(mutations.Count);
        var hasAppliedMutations = false;
        var latestServerVersionByOrderId = new Dictionary<Guid, long?>();

        foreach (var mutation in mutations)
        {
            var mutationId = NormalizeOptional(mutation.MutationId);
            if (string.IsNullOrWhiteSpace(mutationId))
            {
                results.Add(Rejected(string.Empty, "VALIDATION_REQUIRED_FIELD"));
                continue;
            }

            var order = await commandStore.LoadOrder(mutation.OrderId, ct);
            if (order is null)
            {
                results.Add(Rejected(mutationId, "ORDER_NOT_FOUND"));
                continue;
            }

            if (order.ContractorAccountId != actor.TenantAccountId)
            {
                results.Add(Rejected(mutationId, "TENANT_SCOPE_VIOLATION"));
                continue;
            }

            if (!await commandStore.IsOrderInActorScope(actor, order.OrderId, ct))
            {
                results.Add(Rejected(mutationId, "ORDER_ASSIGNMENT_NOT_FOUND"));
                continue;
            }

            if (!TryNormalizeMutationType(mutation.Type, out var normalizedMutationType))
            {
                results.Add(Rejected(mutationId, "FOREMAN_SYNC_UNSUPPORTED_MUTATION_TYPE"));
                continue;
            }

            var duplicatePayload = await historyStore.FindPayloadByMutation(
                mutation.OrderId,
                ForemanHistoryEventKind.MobileSyncMutationApplied,
                mutationId,
                ct);
            if (duplicatePayload is not null)
            {
                var duplicateServerVersion = TryReadPayloadLong(duplicatePayload, "serverVersion");
                latestServerVersionByOrderId[mutation.OrderId] = duplicateServerVersion;
                results.Add(new MobileSyncBatchMutationResult(
                    mutationId,
                    "duplicate",
                    duplicateServerVersion,
                    null,
                    null));
                continue;
            }

            if (!ForemanMobileSyncPayloadNormalizer.TryNormalize(normalizedMutationType, mutation.Payload, out var normalizedPayload))
            {
                results.Add(Rejected(mutationId, "FOREMAN_SYNC_INVALID_PAYLOAD"));
                continue;
            }

            if (!latestServerVersionByOrderId.TryGetValue(mutation.OrderId, out var latestServerVersion))
            {
                latestServerVersion = await GetLatestMobileSyncServerVersion(mutation.OrderId, ct);
                latestServerVersionByOrderId[mutation.OrderId] = latestServerVersion;
            }

            if (mutation.BaseVersion.HasValue
                && latestServerVersion.HasValue
                && mutation.BaseVersion.Value < latestServerVersion.Value)
            {
                results.Add(new MobileSyncBatchMutationResult(
                    mutationId,
                    "conflict",
                    latestServerVersion,
                    "FOREMAN_SYNC_BASE_VERSION_CONFLICT",
                    BuildMobileSyncConflictPatch(order, latestServerVersion.Value)));
                continue;
            }

            var occurredAt = DateTimeOffset.UtcNow;
            var workflowState = await commandStore.GetWorkflowState(order.OrderId, ct);
            await ApplyOwnerMutation(order, normalizedMutationType, normalizedPayload, mutationId, actor, occurredAt, ct);
            workflowState = ApplyWorkflowTransition(workflowState, normalizedMutationType, normalizedPayload, occurredAt);
            var serverVersion = occurredAt.ToUnixTimeMilliseconds();
            historyStore.Append(new ForemanHistoryAppend(
                mutation.OrderId,
                occurredAt,
                ForemanHistoryEventKind.MobileSyncMutationApplied,
                actor.RoleWire,
                actor.AccountId,
                JsonSerializer.Serialize(new
                {
                    mutationId,
                    type = ForemanWorkflowVocabularyWireMapper.ToWire(normalizedMutationType),
                    deviceId = NormalizeOptional(mutation.DeviceId),
                    createdAt = NormalizeOptional(mutation.CreatedAt),
                    payload = normalizedPayload,
                    baseVersion = mutation.BaseVersion,
                    serverVersion,
                })));
            commandStore.ApplyWorkflowState(order.OrderId, workflowState, occurredAt);

            results.Add(new MobileSyncBatchMutationResult(
                mutationId,
                "applied",
                serverVersion,
                null,
                null));
            hasAppliedMutations = true;
            latestServerVersionByOrderId[mutation.OrderId] = serverVersion;
        }

        if (hasAppliedMutations)
            await commandStore.SaveChanges(ct);

        return new OrdersUseCaseResult.Success(new { results });
    }

    private async Task<long?> GetLatestMobileSyncServerVersion(Guid orderId, CancellationToken ct)
    {
        var latestPayload = await historyStore.FindLatestPayload(orderId, ForemanHistoryEventKind.MobileSyncMutationApplied, ct);
        return TryReadPayloadLong(latestPayload, "serverVersion");
    }

    private async Task ApplyOwnerMutation(
        ForemanOrderCommandScope order,
        ForemanMobileSyncMutationType mutationType,
        JsonObject payload,
        string mutationId,
        OrdersActorContext actor,
        DateTimeOffset occurredAt,
        CancellationToken ct)
    {
        if (mutationType != ForemanMobileSyncMutationType.Workflow)
            return;

        if (!ForemanWorkflowVocabularyWireMapper.TryParseMobileSyncWorkflowOperation(
                ForemanMobileSyncPayloadNormalizer.ReadString(payload, "operation"),
                out var operation))
            return;

        if (operation == ForemanMobileSyncWorkflowOperation.DuringObjectUpsert)
        {
            var objectId = ForemanMobileSyncPayloadNormalizer.ReadString(payload, "duringObjectId");
            var name = ForemanMobileSyncPayloadNormalizer.ReadString(payload, "name");
            if (string.IsNullOrWhiteSpace(objectId) || string.IsNullOrWhiteSpace(name))
                return;

            await duringUseCases.ApplyDuringObjectIdentityMutation(
                order.OrderId,
                order.ContractorAccountId,
                objectId,
                name,
                ForemanMobileSyncPayloadNormalizer.ReadBool(payload, "isClientWarehouse"),
                ForemanMobileSyncPayloadNormalizer.ReadBool(payload, "isMissingOnStore"),
                mutationId,
                actor,
                occurredAt,
                ct);
            return;
        }

        if (operation == ForemanMobileSyncWorkflowOperation.CroGasClear)
        {
            await croGasUseCases.ArchiveActiveCroGasMedia(order.OrderId, mutationId, actor, occurredAt, ct);
            croGasUseCases.AppendDuringCroGasClearedHistory(order.OrderId, mutationId, actor, occurredAt);
            return;
        }

        if (operation == ForemanMobileSyncWorkflowOperation.CroGasUpsert)
        {
            var mode = ForemanMobileSyncPayloadNormalizer.ReadString(payload, "mode");
            if (string.IsNullOrWhiteSpace(mode))
                return;

            croGasUseCases.AppendDuringCroGasSavedHistory(
                order.OrderId,
                mode,
                ForemanMobileSyncPayloadNormalizer.ReadString(payload, "quantityKg"),
                new ForemanCroGasPhotoSnapshotDto(
                    ForemanMobileSyncPayloadNormalizer.ReadNestedString(payload, "nameplate", "clientPhotoId"),
                    ForemanMobileSyncPayloadNormalizer.ReadNestedString(payload, "nameplate", "mediaId")),
                new ForemanCroGasPhotoSnapshotDto(
                    ForemanMobileSyncPayloadNormalizer.ReadNestedString(payload, "scaleWithCylinder", "clientPhotoId"),
                    ForemanMobileSyncPayloadNormalizer.ReadNestedString(payload, "scaleWithCylinder", "mediaId")),
                mutationId,
                actor,
                occurredAt);
        }
    }

    private static OrderForemanWorkflowState ApplyWorkflowTransition(
        OrderForemanWorkflowState state,
        ForemanMobileSyncMutationType mutationType,
        JsonObject payload,
        DateTimeOffset occurredAt)
    {
        if (mutationType != ForemanMobileSyncMutationType.Workflow)
            return state;

        if (!ForemanWorkflowVocabularyWireMapper.TryParseMobileSyncWorkflowOperation(
                ForemanMobileSyncPayloadNormalizer.ReadString(payload, "operation"),
                out var operation))
            return state;

        return operation switch
        {
            ForemanMobileSyncWorkflowOperation.BeforeSubmitted => OrderForemanWorkflowStateMachine.ApplyBeforeSubmitted(state, occurredAt),
            ForemanMobileSyncWorkflowOperation.DuringCompleted => OrderForemanWorkflowStateMachine.ApplyDuringCompleted(state, occurredAt),
            ForemanMobileSyncWorkflowOperation.AfterSubmitted => OrderForemanWorkflowStateMachine.ApplyAfterSubmitted(state, occurredAt),
            _ => state,
        };
    }

    private static bool TryNormalizeMutationType(string? value, out ForemanMobileSyncMutationType normalizedMutationType)
    {
        normalizedMutationType = default;
        var requested = NormalizeOptional(value)?.ToLowerInvariant();
        if (!ForemanWorkflowVocabularyWireMapper.TryParseMobileSyncMutationType(requested, out var parsed))
            return false;

        normalizedMutationType = parsed == ForemanMobileSyncMutationType.Issue
            ? ForemanMobileSyncMutationType.Workflow
            : parsed;
        return true;
    }

    private static JsonObject BuildMobileSyncConflictPatch(ForemanOrderCommandScope order, long latestServerVersion)
        => new()
        {
            ["orderId"] = order.OrderId.ToString(),
            ["businessStatus"] = order.BusinessStatus,
            ["latestServerVersion"] = latestServerVersion,
            ["refreshRequired"] = true,
            ["recommendedAction"] = "refresh-order-state",
        };

    private static long? TryReadPayloadLong(string? payloadJson, string propertyName)
    {
        if (string.IsNullOrWhiteSpace(payloadJson))
            return null;

        try
        {
            using var document = JsonDocument.Parse(payloadJson);
            if (!document.RootElement.TryGetProperty(propertyName, out var property))
                return null;

            return property.ValueKind switch
            {
                JsonValueKind.Number when property.TryGetInt64(out var number) => number,
                JsonValueKind.String when long.TryParse(property.GetString(), out var parsed) => parsed,
                _ => null,
            };
        }
        catch (JsonException)
        {
            return null;
        }
    }

    private static MobileSyncBatchMutationResult Rejected(string mutationId, string errorCode)
        => new(
            mutationId,
            "rejected",
            null,
            errorCode,
            null);

    private static bool IsMobileForemanRole(OrdersRole role)
        => role is OrdersRole.Podwykonawca or OrdersRole.Pracownik;

    private static OrdersUseCaseResult PermissionDenied(OrdersActorContext actor, string resource, string action)
        => new OrdersUseCaseResult.Forbidden(AccessErrorPayload("PERMISSION_DENIED", actor, resource, action));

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

    private sealed record MobileSyncBatchMutationResult(
        string MutationId,
        string Status,
        long? ServerVersion,
        string? ErrorCode,
        JsonObject? ServerStatePatch);
}
