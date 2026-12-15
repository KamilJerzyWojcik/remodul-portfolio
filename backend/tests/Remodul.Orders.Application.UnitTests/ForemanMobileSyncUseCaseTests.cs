using System.Text.Json;
using System.Text.Json.Nodes;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.Workflow;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.ForemanWorkflow;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Application.UnitTests;

public sealed class ForemanMobileSyncUseCaseTests
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    [Fact]
    public async Task Duplicate_mutation_returns_duplicate_without_saving()
    {
        var commandStore = new FakeOrderForemanCommandStore();
        var historyStore = new FakeOrderForemanHistoryStore();
        historyStore.PayloadByMutation[
            (ForemanWorkflowTestData.OrderId, ForemanHistoryEventKind.MobileSyncMutationApplied, "mutation-1")] =
            """{"serverVersion":42}""";
        var useCase = CreateUseCase(commandStore, historyStore);

        var result = await useCase.ProcessBatch(
            [
                WorkflowMutation("mutation-1", new JsonObject
                {
                    ["operation"] = "before_submitted",
                    ["syncRefId"] = "sync-1",
                }),
            ],
            ForemanWorkflowTestData.ForemanActor,
            CancellationToken.None);

        var row = FirstResult(result);
        Assert.Equal("duplicate", row.GetProperty("status").GetString());
        Assert.Equal(42, row.GetProperty("serverVersion").GetInt64());
        Assert.Equal(0, commandStore.SaveChangesCalls);
        Assert.Empty(historyStore.Appends);
    }

    [Fact]
    public async Task Issue_alias_is_normalized_to_workflow_and_applies_state_transition()
    {
        var commandStore = new FakeOrderForemanCommandStore();
        var historyStore = new FakeOrderForemanHistoryStore();
        var useCase = CreateUseCase(commandStore, historyStore);

        var result = await useCase.ProcessBatch(
            [
                WorkflowMutation("mutation-1", new JsonObject
                {
                    ["operation"] = "before_submitted",
                    ["syncRefId"] = "sync-1",
                }, type: "issue"),
            ],
            ForemanWorkflowTestData.ForemanActor,
            CancellationToken.None);

        var row = FirstResult(result);
        Assert.Equal("applied", row.GetProperty("status").GetString());
        Assert.Equal(ForemanWorkflowStepStatus.Submitted, commandStore.WorkflowState.BeforeStatus);
        Assert.Equal(1, commandStore.SaveChangesCalls);

        var syncPayload = LastPayload(historyStore, ForemanHistoryEventKind.MobileSyncMutationApplied);
        Assert.Equal("workflow", syncPayload["type"]?.GetValue<string>());
    }

    [Fact]
    public async Task Stale_base_version_returns_conflict_patch_without_saving()
    {
        var commandStore = new FakeOrderForemanCommandStore();
        var historyStore = new FakeOrderForemanHistoryStore();
        historyStore.LatestPayloadByEvent[
            (ForemanWorkflowTestData.OrderId, ForemanHistoryEventKind.MobileSyncMutationApplied)] =
            """{"serverVersion":100}""";
        var useCase = CreateUseCase(commandStore, historyStore);

        var result = await useCase.ProcessBatch(
            [
                WorkflowMutation("mutation-1", new JsonObject
                {
                    ["operation"] = "before_submitted",
                    ["syncRefId"] = "sync-1",
                }, baseVersion: 99),
            ],
            ForemanWorkflowTestData.ForemanActor,
            CancellationToken.None);

        var row = FirstResult(result);
        Assert.Equal("conflict", row.GetProperty("status").GetString());
        Assert.Equal("FOREMAN_SYNC_BASE_VERSION_CONFLICT", row.GetProperty("errorCode").GetString());
        Assert.True(row.GetProperty("serverStatePatch").GetProperty("refreshRequired").GetBoolean());
        Assert.Equal(0, commandStore.SaveChangesCalls);
        Assert.Empty(historyStore.Appends);
    }

    [Fact]
    public async Task Photo_mutation_defaults_during_required_kind_and_records_canonical_payload()
    {
        var commandStore = new FakeOrderForemanCommandStore();
        var historyStore = new FakeOrderForemanHistoryStore();
        var useCase = CreateUseCase(commandStore, historyStore);

        var result = await useCase.ProcessBatch(
            [
                WorkflowMutation("mutation-1", new JsonObject
                {
                    ["operation"] = "photo_capture",
                    ["syncRefId"] = "sync-1",
                    ["context"] = " during ",
                    ["duringObjectId"] = "object-1",
                    ["duringShotKey"] = " FRONT ",
                }, type: "photo"),
            ],
            ForemanWorkflowTestData.ForemanActor,
            CancellationToken.None);

        var row = FirstResult(result);
        Assert.Equal("applied", row.GetProperty("status").GetString());

        var syncPayload = LastPayload(historyStore, ForemanHistoryEventKind.MobileSyncMutationApplied);
        Assert.Equal("photo", syncPayload["type"]?.GetValue<string>());
        var payload = syncPayload["payload"]!.AsObject();
        Assert.Equal("photo_capture", payload["operation"]?.GetValue<string>());
        Assert.Equal("during", payload["context"]?.GetValue<string>());
        Assert.Equal("front", payload["duringShotKey"]?.GetValue<string>());
        Assert.Equal("required", payload["duringPhotoKind"]?.GetValue<string>());
        Assert.Equal(1, commandStore.SaveChangesCalls);
    }

    [Fact]
    public async Task Photo_mutation_accepts_during_cro_context_and_records_canonical_shot_key()
    {
        var commandStore = new FakeOrderForemanCommandStore();
        var historyStore = new FakeOrderForemanHistoryStore();
        var useCase = CreateUseCase(commandStore, historyStore);

        var result = await useCase.ProcessBatch(
            [
                WorkflowMutation("mutation-1", new JsonObject
                {
                    ["operation"] = "photo_capture",
                    ["syncRefId"] = "sync-1",
                    ["context"] = "during_cro",
                    ["croGasShotKey"] = " SCALE_WITH_CYLINDER ",
                }, type: "photo"),
            ],
            ForemanWorkflowTestData.ForemanActor,
            CancellationToken.None);

        var row = FirstResult(result);
        Assert.Equal("applied", row.GetProperty("status").GetString());

        var payload = LastPayload(historyStore, ForemanHistoryEventKind.MobileSyncMutationApplied)["payload"]!.AsObject();
        Assert.Equal("during_cro", payload["context"]?.GetValue<string>());
        Assert.Equal("scale_with_cylinder", payload["croGasShotKey"]?.GetValue<string>());
    }

    [Fact]
    public async Task Invalid_workflow_operation_is_rejected_without_saving()
    {
        var commandStore = new FakeOrderForemanCommandStore();
        var historyStore = new FakeOrderForemanHistoryStore();
        var useCase = CreateUseCase(commandStore, historyStore);

        var result = await useCase.ProcessBatch(
            [
                WorkflowMutation("mutation-1", new JsonObject
                {
                    ["operation"] = "unknown_operation",
                    ["syncRefId"] = "sync-1",
                }),
            ],
            ForemanWorkflowTestData.ForemanActor,
            CancellationToken.None);

        var row = FirstResult(result);
        Assert.Equal("rejected", row.GetProperty("status").GetString());
        Assert.Equal("FOREMAN_SYNC_INVALID_PAYLOAD", row.GetProperty("errorCode").GetString());
        Assert.Equal(0, commandStore.SaveChangesCalls);
        Assert.Empty(historyStore.Appends);
    }

    [Fact]
    public async Task Workflow_during_object_upsert_routes_owner_mutation_and_appends_sync_event()
    {
        var commandStore = new FakeOrderForemanCommandStore();
        var historyStore = new FakeOrderForemanHistoryStore();
        var objectWritePort = new RecordingDuringObjectWritePort();
        var useCase = CreateUseCase(commandStore, historyStore, objectWritePort: objectWritePort);

        var result = await useCase.ProcessBatch(
            [
                WorkflowMutation("mutation-1", new JsonObject
                {
                    ["operation"] = "during_object_upsert",
                    ["syncRefId"] = "sync-1",
                    ["duringObjectId"] = "object-1",
                    ["name"] = "Client object",
                    ["isClientWarehouse"] = true,
                }),
            ],
            ForemanWorkflowTestData.ForemanActor,
            CancellationToken.None);

        var row = FirstResult(result);
        Assert.Equal("applied", row.GetProperty("status").GetString());
        Assert.Single(objectWritePort.Upserts);
        Assert.Equal("object-1", objectWritePort.Upserts[0].VisibleObjectId);
        Assert.Contains(historyStore.Appends, item => item.EventKind == ForemanHistoryEventKind.DuringObjectUpserted);
        Assert.Contains(historyStore.Appends, item => item.EventKind == ForemanHistoryEventKind.MobileSyncMutationApplied);
        Assert.Equal(1, commandStore.SaveChangesCalls);
    }

    [Fact]
    public async Task Cro_gas_clear_archives_active_cro_media_and_appends_clear_event()
    {
        var commandStore = new FakeOrderForemanCommandStore();
        var historyStore = new FakeOrderForemanHistoryStore();
        var mediaReadPort = new FakeOrderForemanMediaReadPort();
        mediaReadPort.ActiveCompletedMedia.Add(new ForemanCompletedMediaSnapshot(
            "media-1",
            "during_cro",
            null,
            "nameplate",
            "client-media-1",
            null,
            null,
            [],
            "orders/order/foreman/media-1.jpg",
            "image/jpeg",
            100,
            DateTimeOffset.UtcNow));
        var useCase = CreateUseCase(commandStore, historyStore, mediaReadPort);

        var result = await useCase.ProcessBatch(
            [
                WorkflowMutation("mutation-1", new JsonObject
                {
                    ["operation"] = "cro_gas_clear",
                    ["syncRefId"] = "sync-1",
                }),
            ],
            ForemanWorkflowTestData.ForemanActor,
            CancellationToken.None);

        var row = FirstResult(result);
        Assert.Equal("applied", row.GetProperty("status").GetString());
        Assert.Contains(historyStore.Appends, item => item.EventKind == ForemanHistoryEventKind.MediaArchived);
        Assert.Contains(historyStore.Appends, item => item.EventKind == ForemanHistoryEventKind.DuringCroGasCleared);
        Assert.Contains(historyStore.Appends, item => item.EventKind == ForemanHistoryEventKind.MobileSyncMutationApplied);
        Assert.Equal(1, commandStore.SaveChangesCalls);
    }

    private static ForemanMobileSyncUseCase CreateUseCase(
        FakeOrderForemanCommandStore? commandStore = null,
        FakeOrderForemanHistoryStore? historyStore = null,
        FakeOrderForemanMediaReadPort? mediaReadPort = null,
        RecordingDuringObjectWritePort? objectWritePort = null)
    {
        commandStore ??= new FakeOrderForemanCommandStore();
        historyStore ??= new FakeOrderForemanHistoryStore();
        mediaReadPort ??= new FakeOrderForemanMediaReadPort();
        objectWritePort ??= new RecordingDuringObjectWritePort();
        var croRequirementReadPort = new FakeCroGasRequirementReadPort();
        var duringUseCases = new ForemanDuringUseCases(
            commandStore,
            historyStore,
            objectWritePort,
            new EmptyDuringTopologyReadPort(),
            mediaReadPort,
            croRequirementReadPort);
        var croGasUseCases = new ForemanCroGasUseCases(
            commandStore,
            historyStore,
            mediaReadPort,
            croRequirementReadPort);

        return new ForemanMobileSyncUseCase(commandStore, historyStore, duringUseCases, croGasUseCases);
    }

    private static MobileSyncBatchMutation WorkflowMutation(
        string mutationId,
        JsonObject payload,
        string type = "workflow",
        long? baseVersion = null)
        => new(
            mutationId,
            ForemanWorkflowTestData.OrderId,
            type,
            "device-1",
            null,
            payload,
            baseVersion);

    private static JsonElement FirstResult(OrdersUseCaseResult result)
    {
        var success = Assert.IsType<OrdersUseCaseResult.Success>(result);
        var json = JsonSerializer.Serialize(success.Output, JsonOptions);
        using var document = JsonDocument.Parse(json);
        return document.RootElement.GetProperty("results")[0].Clone();
    }

    private static JsonObject LastPayload(FakeOrderForemanHistoryStore historyStore, ForemanHistoryEventKind eventKind)
        => JsonNode
            .Parse(historyStore.Appends.Last(item => item.EventKind == eventKind).PayloadJson!)!
            .AsObject();

    private sealed class RecordingDuringObjectWritePort : IOrderForemanDuringObjectWritePort
    {
        public List<(Guid OrderId, Guid ContractorAccountId, Guid WarehouseObjectId, string VisibleObjectId, string Name)> Upserts { get; } = [];

        public Task<Guid?> ResolveWarehouseObjectId(Guid orderId, string objectId, CancellationToken ct)
            => Task.FromResult<Guid?>(null);

        public Task UpsertClientWarehouseObject(
            Guid orderId,
            Guid contractorAccountId,
            Guid warehouseObjectId,
            string visibleObjectId,
            string name,
            string createdByRole,
            DateTimeOffset occurredAt,
            CancellationToken ct)
        {
            Upserts.Add((orderId, contractorAccountId, warehouseObjectId, visibleObjectId, name));
            return Task.CompletedTask;
        }

        public Task MarkClientWarehouseObjectAsRegular(Guid orderId, Guid contractorAccountId, Guid warehouseObjectId, CancellationToken ct)
            => Task.CompletedTask;

        public Task<bool> DeleteClientWarehouseObject(Guid orderId, Guid contractorAccountId, Guid warehouseObjectId, CancellationToken ct)
            => Task.FromResult(false);

        public Task<string?> ReadCreatedByRole(Guid orderId, Guid contractorAccountId, Guid warehouseObjectId, CancellationToken ct)
            => Task.FromResult<string?>(null);
    }

    private sealed class EmptyDuringTopologyReadPort : IOrderForemanDuringTopologyReadPort
    {
        public Task<ForemanDuringTopologySnapshot> Read(Guid orderId, CancellationToken ct)
            => Task.FromResult(ForemanDuringTopologySnapshot.Empty);
    }

    private sealed class FakeCroGasRequirementReadPort : IOrderForemanCroGasRequirementReadPort
    {
        public Task<bool> IsCroGasRequired(Guid orderId, CancellationToken ct)
            => Task.FromResult(false);
    }
}
