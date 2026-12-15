using System.Text.Json;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.ForemanWorkflow;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Application.UnitTests;

public sealed class ForemanDuringCroUseCasesTests
{
    [Fact]
    public async Task Upsert_during_object_appends_history_and_routes_client_warehouse_object_through_port()
    {
        var commandStore = new FakeOrderForemanCommandStore();
        var historyStore = new FakeOrderForemanHistoryStore();
        var objectPort = new FakeOrderForemanDuringObjectWritePort();
        var useCases = new ForemanDuringUseCases(
            commandStore,
            historyStore,
            objectPort,
            new FakeOrderForemanDuringTopologyReadPort(),
            new FakeOrderForemanMediaReadPort(),
            new FakeOrderForemanCroGasRequirementReadPort());

        var result = await useCases.UpsertDuringObject(
            ForemanWorkflowTestData.OrderId,
            " object-1 ",
            " Door ",
            isClientWarehouse: true,
            mutationId: " mutation-1 ",
            ForemanWorkflowTestData.ForemanActor,
            CancellationToken.None);

        Assert.IsType<OrdersUseCaseResult.Success>(result);
        Assert.Equal([(ForemanWorkflowTestData.OrderId, ForemanWorkflowTestData.ContractorAccountId, "object-1", "Door")], objectPort.Upserts);
        var append = Assert.Single(historyStore.Appends);
        Assert.Equal(ForemanHistoryEventKind.DuringObjectUpserted, append.EventKind);
        using var payload = JsonDocument.Parse(append.PayloadJson!);
        Assert.Equal("object-1", payload.RootElement.GetProperty("objectId").GetString());
        Assert.Equal("Door", payload.RootElement.GetProperty("name").GetString());
        Assert.True(payload.RootElement.GetProperty("isClientWarehouse").GetBoolean());
        Assert.Equal("mutation-1", payload.RootElement.GetProperty("mutationId").GetString());
        Assert.Equal(1, commandStore.SaveChangesCalls);
    }

    [Fact]
    public async Task Upsert_during_shot_requires_active_completed_media_and_appends_link()
    {
        var historyStore = new FakeOrderForemanHistoryStore();
        var mediaReadPort = new FakeOrderForemanMediaReadPort();
        mediaReadPort.ActiveCompletedMedia.Add(DuringMedia("media-front", "object-1", "front", "client-front"));
        var useCases = new ForemanDuringUseCases(
            new FakeOrderForemanCommandStore(),
            historyStore,
            new FakeOrderForemanDuringObjectWritePort(),
            new FakeOrderForemanDuringTopologyReadPort(),
            mediaReadPort,
            new FakeOrderForemanCroGasRequirementReadPort());

        var result = await useCases.UpsertDuringShot(
            ForemanWorkflowTestData.OrderId,
            " object-1 ",
            " FRONT ",
            clientPhotoId: " client-front ",
            mediaId: null,
            mutationId: " mutation-shot ",
            ForemanWorkflowTestData.ForemanActor,
            CancellationToken.None);

        Assert.IsType<OrdersUseCaseResult.Success>(result);
        var append = Assert.Single(historyStore.Appends);
        Assert.Equal(ForemanHistoryEventKind.DuringShotUpserted, append.EventKind);
        using var payload = JsonDocument.Parse(append.PayloadJson!);
        Assert.Equal("object-1", payload.RootElement.GetProperty("objectId").GetString());
        Assert.Equal("front", payload.RootElement.GetProperty("shotKey").GetString());
        Assert.Equal("client-front", payload.RootElement.GetProperty("clientPhotoId").GetString());
        Assert.Equal("media-front", payload.RootElement.GetProperty("mediaId").GetString());
    }

    [Fact]
    public async Task Complete_during_validates_snapshot_and_applies_during_completed_state()
    {
        var commandStore = new FakeOrderForemanCommandStore
        {
            WorkflowState = OrderForemanWorkflowStateMachine.ApplyBeforeDecision(
                OrderForemanWorkflowStateMachine.ApplyBeforeSubmitted(
                    OrderForemanWorkflowStateMachine.CreateDefault(),
                    DateTimeOffset.UtcNow),
                ForemanWorkflowTestData.PartnerActor.Role,
                ForemanDecision.Approved,
                DateTimeOffset.UtcNow),
        };
        var historyStore = new FakeOrderForemanHistoryStore();
        var topologyPort = new FakeOrderForemanDuringTopologyReadPort();
        topologyPort.Snapshot = new ForemanDuringTopologySnapshot(
            [new ForemanDuringTopologyObject("object-1", "Door", DateTimeOffset.UtcNow, false, null, null, null)],
            new Dictionary<(string ObjectId, string ShotKey), ForemanDuringTopologyShot>
            {
                [("object-1", "front")] = new("object-1", "front", "client-front", "media-front", DateTimeOffset.UtcNow),
                [("object-1", "left")] = new("object-1", "left", "client-left", "media-left", DateTimeOffset.UtcNow),
                [("object-1", "right")] = new("object-1", "right", "client-right", "media-right", DateTimeOffset.UtcNow),
                [("object-1", "back")] = new("object-1", "back", "client-back", "media-back", DateTimeOffset.UtcNow),
            });
        var mediaReadPort = new FakeOrderForemanMediaReadPort();
        mediaReadPort.ActiveCompletedMedia.AddRange(
        [
            DuringMedia("media-front", "object-1", "front", "client-front"),
            DuringMedia("media-left", "object-1", "left", "client-left"),
            DuringMedia("media-right", "object-1", "right", "client-right"),
            DuringMedia("media-back", "object-1", "back", "client-back"),
        ]);
        var useCases = new ForemanDuringUseCases(
            commandStore,
            historyStore,
            new FakeOrderForemanDuringObjectWritePort(),
            topologyPort,
            mediaReadPort,
            new FakeOrderForemanCroGasRequirementReadPort());

        var result = await useCases.CompleteDuring(
            ForemanWorkflowTestData.OrderId,
            [new ForemanDuringObjectSnapshotDto(
                "object-1",
                new("client-front", "media-front"),
                new("client-left", "media-left"),
                new("client-right", "media-right"),
                new("client-back", "media-back"),
                [])],
            croGas: null,
            mutationId: " mutation-complete ",
            ForemanWorkflowTestData.ForemanActor,
            CancellationToken.None);

        Assert.IsType<OrdersUseCaseResult.Success>(result);
        Assert.Equal(ForemanHistoryEventKind.DuringCompleted, Assert.Single(historyStore.Appends).EventKind);
        Assert.Equal(ForemanWorkflowStepStatus.Confirmed, commandStore.WorkflowState.DuringStatus);
        Assert.Equal(ForemanWorkflowStep.After, commandStore.WorkflowState.CurrentStep);
        Assert.Equal(1, commandStore.SaveChangesCalls);
    }

    [Fact]
    public async Task Complete_during_rejects_non_numeric_cro_quantity()
    {
        var commandStore = ForemanCommandStoreWithConfirmedBefore();
        var historyStore = new FakeOrderForemanHistoryStore();
        var topologyPort = new FakeOrderForemanDuringTopologyReadPort();
        topologyPort.Snapshot = new ForemanDuringTopologySnapshot(
            [new ForemanDuringTopologyObject("object-1", "Door", DateTimeOffset.UtcNow, false, null, null, null)],
            new Dictionary<(string ObjectId, string ShotKey), ForemanDuringTopologyShot>
            {
                [("object-1", "front")] = new("object-1", "front", "client-front", "media-front", DateTimeOffset.UtcNow),
                [("object-1", "left")] = new("object-1", "left", "client-left", "media-left", DateTimeOffset.UtcNow),
                [("object-1", "right")] = new("object-1", "right", "client-right", "media-right", DateTimeOffset.UtcNow),
                [("object-1", "back")] = new("object-1", "back", "client-back", "media-back", DateTimeOffset.UtcNow),
            });
        var mediaReadPort = new FakeOrderForemanMediaReadPort();
        mediaReadPort.ActiveCompletedMedia.AddRange(
        [
            DuringMedia("media-front", "object-1", "front", "client-front"),
            DuringMedia("media-left", "object-1", "left", "client-left"),
            DuringMedia("media-right", "object-1", "right", "client-right"),
            DuringMedia("media-back", "object-1", "back", "client-back"),
            CroMedia("media-nameplate", "nameplate", "client-nameplate"),
            CroMedia("media-scale", "scale_with_cylinder", "client-scale"),
        ]);
        var useCases = new ForemanDuringUseCases(
            commandStore,
            historyStore,
            new FakeOrderForemanDuringObjectWritePort(),
            topologyPort,
            mediaReadPort,
            new FakeOrderForemanCroGasRequirementReadPort { IsRequired = true });

        var result = await useCases.CompleteDuring(
            ForemanWorkflowTestData.OrderId,
            [new ForemanDuringObjectSnapshotDto(
                "object-1",
                new("client-front", "media-front"),
                new("client-left", "media-left"),
                new("client-right", "media-right"),
                new("client-back", "media-back"),
                [])],
            new ForemanCroGasSnapshotDto(
                "measured",
                "abc",
                new("client-nameplate", "media-nameplate"),
                new("client-scale", "media-scale")),
            mutationId: "mutation-complete-invalid-cro",
            ForemanWorkflowTestData.ForemanActor,
            CancellationToken.None);

        var conflict = Assert.IsType<OrdersUseCaseResult.Conflict>(result);
        Assert.Contains("FOREMAN_CRO_GAS_QUANTITY_INVALID", JsonSerializer.Serialize(conflict.Output));
        Assert.Empty(historyStore.Appends);
        Assert.Equal(ForemanWorkflowStepStatus.NotStarted, commandStore.WorkflowState.DuringStatus);
        Assert.Equal(0, commandStore.SaveChangesCalls);
    }

    [Fact]
    public async Task Save_cro_gas_appends_measured_snapshot_when_required_photos_are_ready()
    {
        var historyStore = new FakeOrderForemanHistoryStore();
        var mediaReadPort = new FakeOrderForemanMediaReadPort();
        mediaReadPort.ActiveCompletedMedia.AddRange(
        [
            CroMedia("media-nameplate", "nameplate", "client-nameplate"),
            CroMedia("media-scale", "scale_with_cylinder", "client-scale"),
        ]);
        var useCases = new ForemanCroGasUseCases(
            ForemanCommandStoreWithConfirmedBefore(),
            historyStore,
            mediaReadPort,
            new FakeOrderForemanCroGasRequirementReadPort { IsRequired = true });

        var result = await useCases.SaveDuringCroGas(
            ForemanWorkflowTestData.OrderId,
            new ForemanCroGasSnapshotDto(
                " measured ",
                " 12.5 ",
                new(" client-nameplate ", null),
                new(null, " media-scale ")),
            mutationId: " mutation-cro ",
            ForemanWorkflowTestData.ForemanActor,
            CancellationToken.None);

        Assert.IsType<OrdersUseCaseResult.Success>(result);
        var append = Assert.Single(historyStore.Appends);
        Assert.Equal(ForemanHistoryEventKind.DuringCroGasSaved, append.EventKind);
        using var payload = JsonDocument.Parse(append.PayloadJson!);
        Assert.Equal("measured", payload.RootElement.GetProperty("mode").GetString());
        Assert.Equal("12.5", payload.RootElement.GetProperty("quantityKg").GetString());
        Assert.Equal("mutation-cro", payload.RootElement.GetProperty("mutationId").GetString());
    }

    [Fact]
    public async Task Save_cro_gas_rejects_non_numeric_quantity()
    {
        var historyStore = new FakeOrderForemanHistoryStore();
        var mediaReadPort = new FakeOrderForemanMediaReadPort();
        mediaReadPort.ActiveCompletedMedia.AddRange(
        [
            CroMedia("media-nameplate", "nameplate", "client-nameplate"),
            CroMedia("media-scale", "scale_with_cylinder", "client-scale"),
        ]);
        var commandStore = ForemanCommandStoreWithConfirmedBefore();
        var useCases = new ForemanCroGasUseCases(
            commandStore,
            historyStore,
            mediaReadPort,
            new FakeOrderForemanCroGasRequirementReadPort { IsRequired = true });

        var result = await useCases.SaveDuringCroGas(
            ForemanWorkflowTestData.OrderId,
            new ForemanCroGasSnapshotDto(
                "measured",
                "abc",
                new("client-nameplate", null),
                new(null, "media-scale")),
            mutationId: "mutation-cro-invalid",
            ForemanWorkflowTestData.ForemanActor,
            CancellationToken.None);

        var conflict = Assert.IsType<OrdersUseCaseResult.Conflict>(result);
        Assert.Contains("FOREMAN_CRO_GAS_QUANTITY_INVALID", JsonSerializer.Serialize(conflict.Output));
        Assert.Empty(historyStore.Appends);
        Assert.Equal(0, commandStore.SaveChangesCalls);
    }

    [Fact]
    public async Task Clear_cro_gas_archives_active_cro_photos_and_appends_clear_event()
    {
        var historyStore = new FakeOrderForemanHistoryStore();
        var mediaReadPort = new FakeOrderForemanMediaReadPort();
        mediaReadPort.ActiveCompletedMedia.AddRange(
        [
            CroMedia("media-nameplate", "nameplate", "client-nameplate"),
            CroMedia("media-scale", "scale_with_cylinder", "client-scale"),
            DuringMedia("media-front", "object-1", "front", "client-front"),
        ]);
        var useCases = new ForemanCroGasUseCases(
            ForemanCommandStoreWithConfirmedBefore(),
            historyStore,
            mediaReadPort,
            new FakeOrderForemanCroGasRequirementReadPort { IsRequired = true });

        var result = await useCases.ClearDuringCroGas(
            ForemanWorkflowTestData.OrderId,
            mutationId: " mutation-clear ",
            ForemanWorkflowTestData.ForemanActor,
            CancellationToken.None);

        Assert.IsType<OrdersUseCaseResult.Success>(result);
        Assert.Equal(
            [ForemanHistoryEventKind.MediaArchived, ForemanHistoryEventKind.MediaArchived, ForemanHistoryEventKind.DuringCroGasCleared],
            historyStore.Appends.Select(x => x.EventKind).ToArray());
        Assert.All(historyStore.Appends.Take(2), append =>
        {
            using var payload = JsonDocument.Parse(append.PayloadJson!);
            Assert.Equal("during_cro", payload.RootElement.GetProperty("context").GetString());
            Assert.Equal("deleted", payload.RootElement.GetProperty("reason").GetString());
        });
    }

    private static FakeOrderForemanCommandStore ForemanCommandStoreWithConfirmedBefore()
        => new()
        {
            WorkflowState = OrderForemanWorkflowStateMachine.ApplyBeforeDecision(
                OrderForemanWorkflowStateMachine.ApplyBeforeSubmitted(
                    OrderForemanWorkflowStateMachine.CreateDefault(),
                    DateTimeOffset.UtcNow),
                ForemanWorkflowTestData.PartnerActor.Role,
                ForemanDecision.Approved,
                DateTimeOffset.UtcNow),
        };

    private static ForemanCompletedMediaSnapshot DuringMedia(string mediaId, string objectId, string shotKey, string clientMediaId)
        => new(
            mediaId,
            "during",
            objectId,
            shotKey,
            clientMediaId,
            TagKind: null,
            TagValue: null,
            AdditionalTags: [],
            StoredPath: $"orders/{ForemanWorkflowTestData.OrderId:D}/foreman-media/{mediaId}.jpg",
            ContentType: "image/jpeg",
            Size: 123,
            CompletedAt: DateTimeOffset.UtcNow);

    private static ForemanCompletedMediaSnapshot CroMedia(string mediaId, string shotKey, string clientMediaId)
        => new(
            mediaId,
            "during_cro",
            ObjectId: null,
            ShotKey: shotKey,
            ClientMediaId: clientMediaId,
            TagKind: null,
            TagValue: null,
            AdditionalTags: [],
            StoredPath: $"orders/{ForemanWorkflowTestData.OrderId:D}/foreman-media/{mediaId}.jpg",
            ContentType: "image/jpeg",
            Size: 123,
            CompletedAt: DateTimeOffset.UtcNow);

    private sealed class FakeOrderForemanDuringObjectWritePort : IOrderForemanDuringObjectWritePort
    {
        public List<(Guid OrderId, Guid ContractorAccountId, string ObjectId, string Name)> Upserts { get; } = [];
        public List<(Guid OrderId, Guid ContractorAccountId, Guid WarehouseObjectId)> Removes { get; } = [];
        public Dictionary<string, Guid?> WarehouseObjectIdsByObjectId { get; } = [];

        public Task<Guid?> ResolveWarehouseObjectId(Guid orderId, string objectId, CancellationToken ct)
            => Task.FromResult(WarehouseObjectIdsByObjectId.GetValueOrDefault(objectId));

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
            Upserts.Add((orderId, contractorAccountId, visibleObjectId, name));
            WarehouseObjectIdsByObjectId[visibleObjectId] = warehouseObjectId;
            return Task.CompletedTask;
        }

        public Task MarkClientWarehouseObjectAsRegular(
            Guid orderId,
            Guid contractorAccountId,
            Guid warehouseObjectId,
            CancellationToken ct)
        {
            Removes.Add((orderId, contractorAccountId, warehouseObjectId));
            return Task.CompletedTask;
        }

        public Task<bool> DeleteClientWarehouseObject(
            Guid orderId,
            Guid contractorAccountId,
            Guid warehouseObjectId,
            CancellationToken ct)
            => Task.FromResult(false);

        public Task<string?> ReadCreatedByRole(
            Guid orderId,
            Guid contractorAccountId,
            Guid warehouseObjectId,
            CancellationToken ct)
            => Task.FromResult<string?>(null);
    }

    private sealed class FakeOrderForemanDuringTopologyReadPort : IOrderForemanDuringTopologyReadPort
    {
        public ForemanDuringTopologySnapshot Snapshot { get; set; } = ForemanDuringTopologySnapshot.Empty;

        public Task<ForemanDuringTopologySnapshot> Read(Guid orderId, CancellationToken ct)
            => Task.FromResult(Snapshot);
    }

    private sealed class FakeOrderForemanCroGasRequirementReadPort : IOrderForemanCroGasRequirementReadPort
    {
        public bool IsRequired { get; init; }

        public Task<bool> IsCroGasRequired(Guid orderId, CancellationToken ct)
            => Task.FromResult(IsRequired);
    }
}
