using System.Text.Json.Nodes;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.ForemanWorkflow;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Application.UnitTests;

public sealed class OrderForemanWorkflowWriteFacadeTests
{
    private static readonly Guid OrderId = Guid.Parse("aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa");
    private static readonly OrdersActorContext Actor = new(Guid.Parse("bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"), OrdersRole.Podwykonawca, Guid.Parse("cccccccc-cccc-cccc-cccc-cccccccccccc"));

    [Fact]
    public async Task CompleteMedia_publishes_workflow_notification_after_success()
    {
        var notifications = new FakeNotificationPort();
        var facade = new OrderForemanWorkflowWriteFacade(
            CreateIssueUseCases(),
            CreateWorkflowUseCases(),
            CreateMediaUseCasesWithUploadedMedia(),
            CreateDuringUseCases(),
            CreateCroGasUseCases(),
            CreateAdditionalNoteUseCases(),
            CreateMobileSyncUseCase(),
            notifications,
            new FakeOrdersUnitOfWork());

        var result = await facade.CompleteMedia(OrderId, "media-1", "mutation-1", null, null, [], Actor, CancellationToken.None);

        Assert.IsType<OrdersUseCaseResult.Success>(result);
        Assert.Equal([OrderId], notifications.PublishedOrderIds);
    }

    [Fact]
    public async Task CompleteMedia_does_not_publish_workflow_notification_after_non_success()
    {
        var notifications = new FakeNotificationPort();
        var facade = new OrderForemanWorkflowWriteFacade(
            CreateIssueUseCases(),
            CreateWorkflowUseCases(),
            CreateMediaUseCases(),
            CreateDuringUseCases(),
            CreateCroGasUseCases(),
            CreateAdditionalNoteUseCases(),
            CreateMobileSyncUseCase(),
            notifications,
            new FakeOrdersUnitOfWork());

        var result = await facade.CompleteMedia(OrderId, "media-1", "mutation-1", null, null, [], Actor, CancellationToken.None);

        Assert.IsType<OrdersUseCaseResult.NotFound>(result);
        Assert.Empty(notifications.PublishedOrderIds);
    }

    [Fact]
    public async Task ProcessMobileSyncBatch_publishes_once_per_distinct_order_after_success()
    {
        var otherOrderId = Guid.Parse("dddddddd-dddd-dddd-dddd-dddddddddddd");
        var notifications = new FakeNotificationPort();
        var facade = new OrderForemanWorkflowWriteFacade(
            CreateIssueUseCases(),
            CreateWorkflowUseCases(),
            CreateMediaUseCases(),
            CreateDuringUseCases(),
            CreateCroGasUseCases(),
            CreateAdditionalNoteUseCases(),
            CreateMobileSyncUseCase(),
            notifications,
            new FakeOrdersUnitOfWork());
        var mutations = new[]
        {
            new MobileSyncBatchMutation("m1", OrderId, "workflow", "device", null, new JsonObject(), null),
            new MobileSyncBatchMutation("m2", OrderId, "workflow", "device", null, new JsonObject(), null),
            new MobileSyncBatchMutation("m3", otherOrderId, "workflow", "device", null, new JsonObject(), null),
        };

        var result = await facade.ProcessMobileSyncBatch(mutations, Actor, CancellationToken.None);

        Assert.IsType<OrdersUseCaseResult.Success>(result);
        Assert.Equal([OrderId, otherOrderId], notifications.PublishedOrderIds);
    }

    [Fact]
    public async Task ReportScopeIssue_uses_issue_use_case_instead_of_legacy_port()
    {
        var commandStore = new FakeOrderForemanCommandStore();
        var historyStore = new FakeOrderForemanHistoryStore();
        var notifications = new FakeNotificationPort();
        var facade = new OrderForemanWorkflowWriteFacade(
            new ForemanIssueUseCases(commandStore, historyStore),
            CreateWorkflowUseCases(),
            CreateMediaUseCases(),
            CreateDuringUseCases(),
            CreateCroGasUseCases(),
            CreateAdditionalNoteUseCases(),
            CreateMobileSyncUseCase(),
            notifications,
            new FakeOrdersUnitOfWork());

        var result = await facade.ReportScopeIssue(
            OrderId,
            "expand",
            photosCount: 1,
            note: null,
            mutationId: "mutation-1",
            Actor,
            CancellationToken.None);

        Assert.IsType<OrdersUseCaseResult.Success>(result);
        Assert.Single(historyStore.Appends);
        Assert.Equal(1, commandStore.SaveChangesCalls);
        Assert.Empty(notifications.PublishedOrderIds);
    }

    [Fact]
    public async Task StartBefore_uses_workflow_use_case_instead_of_legacy_port()
    {
        var commandStore = new FakeOrderForemanCommandStore();
        var historyStore = new FakeOrderForemanHistoryStore();
        var notifications = new FakeNotificationPort();
        var facade = new OrderForemanWorkflowWriteFacade(
            CreateIssueUseCases(),
            new ForemanWorkflowUseCases(
                commandStore,
                historyStore,
                new FakeOrderForemanMediaReadPort(),
                new FakeOrderForemanActionNotificationPort()),
            CreateMediaUseCases(),
            CreateDuringUseCases(),
            CreateCroGasUseCases(),
            CreateAdditionalNoteUseCases(),
            CreateMobileSyncUseCase(),
            notifications,
            new FakeOrdersUnitOfWork());

        var result = await facade.StartBefore(
            OrderId,
            mutationId: "mutation-1",
            Actor,
            CancellationToken.None);

        Assert.IsType<OrdersUseCaseResult.Success>(result);
        Assert.Single(historyStore.Appends);
        Assert.Equal(1, commandStore.SaveChangesCalls);
        Assert.Equal([OrderId], notifications.PublishedOrderIds);
    }

    [Fact]
    public async Task DecideBefore_publishes_workflow_notification_after_success()
    {
        var commandStore = new FakeOrderForemanCommandStore
        {
            WorkflowState = OrderForemanWorkflowStateMachine.ApplyBeforeSubmitted(
                OrderForemanWorkflowStateMachine.CreateDefault(),
                DateTimeOffset.UtcNow),
        };
        var historyStore = new FakeOrderForemanHistoryStore();
        var notifications = new FakeNotificationPort();
        var facade = CreateFacadeWithWorkflowUseCases(commandStore, historyStore, notifications);

        var result = await facade.DecideBefore(
            OrderId,
            decision: "approved",
            note: null,
            mutationId: "mutation-1",
            ForemanWorkflowTestData.PartnerActor,
            CancellationToken.None);

        Assert.IsType<OrdersUseCaseResult.Success>(result);
        Assert.Equal([OrderId], notifications.PublishedOrderIds);
    }

    [Fact]
    public async Task DecideAfter_publishes_workflow_notification_after_success()
    {
        var commandStore = new FakeOrderForemanCommandStore
        {
            WorkflowState = OrderForemanWorkflowStateMachine.ApplyAfterSubmitted(
                OrderForemanWorkflowStateMachine.ApplyDuringCompleted(
                    OrderForemanWorkflowStateMachine.ApplyBeforeDecision(
                        OrderForemanWorkflowStateMachine.ApplyBeforeSubmitted(
                            OrderForemanWorkflowStateMachine.CreateDefault(),
                            DateTimeOffset.UtcNow),
                        ForemanWorkflowTestData.PartnerActor.Role,
                        ForemanDecision.Approved,
                        DateTimeOffset.UtcNow),
                    DateTimeOffset.UtcNow),
                DateTimeOffset.UtcNow),
        };
        var historyStore = new FakeOrderForemanHistoryStore();
        var notifications = new FakeNotificationPort();
        var facade = CreateFacadeWithWorkflowUseCases(commandStore, historyStore, notifications);

        var result = await facade.DecideAfter(
            OrderId,
            decision: "approved",
            note: null,
            mutationId: "mutation-1",
            ForemanWorkflowTestData.PartnerActor,
            CancellationToken.None);

        Assert.IsType<OrdersUseCaseResult.Success>(result);
        Assert.Equal([OrderId], notifications.PublishedOrderIds);
    }

    private static ForemanIssueUseCases CreateIssueUseCases()
        => new(new FakeOrderForemanCommandStore(), new FakeOrderForemanHistoryStore());

    private static OrderForemanWorkflowWriteFacade CreateFacadeWithWorkflowUseCases(
        FakeOrderForemanCommandStore commandStore,
        FakeOrderForemanHistoryStore historyStore,
        FakeNotificationPort notifications)
        => new(
            CreateIssueUseCases(),
            new ForemanWorkflowUseCases(
                commandStore,
                historyStore,
                new FakeOrderForemanMediaReadPort(),
                new FakeOrderForemanActionNotificationPort()),
            CreateMediaUseCases(),
            CreateDuringUseCases(),
            CreateCroGasUseCases(),
            CreateAdditionalNoteUseCases(),
            CreateMobileSyncUseCase(),
            notifications,
            new FakeOrdersUnitOfWork());

    private static ForemanWorkflowUseCases CreateWorkflowUseCases()
        => new(
            new FakeOrderForemanCommandStore(),
            new FakeOrderForemanHistoryStore(),
            new FakeOrderForemanMediaReadPort(),
            new FakeOrderForemanActionNotificationPort());

    private static ForemanMediaUseCases CreateMediaUseCases()
    {
        var commandStore = new FakeOrderForemanCommandStore();
        var historyStore = new FakeOrderForemanHistoryStore();
        var mediaReadPort = new FakeOrderForemanMediaReadPort();
        return new ForemanMediaUseCases(
            new ForemanMediaInitUseCase(commandStore, historyStore),
            new ForemanMediaContentUseCase(commandStore, historyStore, new FakeMediaStorage()),
            new ForemanMediaCompletionUseCase(commandStore, historyStore, mediaReadPort),
            new ForemanMediaArchiveUseCase(commandStore, historyStore, mediaReadPort));
    }

    private static ForemanDuringUseCases CreateDuringUseCases()
        => new(
            new FakeOrderForemanCommandStore(),
            new FakeOrderForemanHistoryStore(),
            new FakeDuringObjectWritePort(),
            new FakeDuringTopologyReadPort(),
            new FakeOrderForemanMediaReadPort(),
            new FakeCroGasRequirementReadPort());

    private static ForemanCroGasUseCases CreateCroGasUseCases()
        => new(
            new FakeOrderForemanCommandStore(),
            new FakeOrderForemanHistoryStore(),
            new FakeOrderForemanMediaReadPort(),
            new FakeCroGasRequirementReadPort());

    private static ForemanAdditionalNoteUseCases CreateAdditionalNoteUseCases()
        => new(new FakeOrderForemanCommandStore(), new FakeOrderForemanHistoryStore());

    private static ForemanMobileSyncUseCase CreateMobileSyncUseCase()
    {
        var commandStore = new FakeOrderForemanCommandStore();
        var historyStore = new FakeOrderForemanHistoryStore();
        var mediaReadPort = new FakeOrderForemanMediaReadPort();
        var croGasRequirementReadPort = new FakeCroGasRequirementReadPort();
        var duringUseCases = new ForemanDuringUseCases(
            commandStore,
            historyStore,
            new FakeDuringObjectWritePort(),
            new FakeDuringTopologyReadPort(),
            mediaReadPort,
            croGasRequirementReadPort);
        var croGasUseCases = new ForemanCroGasUseCases(
            commandStore,
            historyStore,
            mediaReadPort,
            croGasRequirementReadPort);
        return new ForemanMobileSyncUseCase(commandStore, historyStore, duringUseCases, croGasUseCases);
    }

    private static ForemanMediaUseCases CreateMediaUseCasesWithUploadedMedia()
    {
        var historyStore = new FakeOrderForemanHistoryStore();
        historyStore.LatestPayloadByMediaId[(OrderId, ForemanHistoryEventKind.MediaInitRequested, "media-1")] =
            """{"mediaId":"media-1","context":"before","clientMediaId":"client-1","mime":"image/jpeg"}""";
        historyStore.LatestPayloadByMediaId[(OrderId, ForemanHistoryEventKind.MediaContentUploaded, "media-1")] =
            """{"mediaId":"media-1","contentType":"image/jpeg","size":123,"storedPath":"orders/aaaaaaaa/foreman-media/media-1.jpg"}""";

        var commandStore = new FakeOrderForemanCommandStore();
        var mediaReadPort = new FakeOrderForemanMediaReadPort();
        return new ForemanMediaUseCases(
            new ForemanMediaInitUseCase(commandStore, historyStore),
            new ForemanMediaContentUseCase(commandStore, historyStore, new FakeMediaStorage()),
            new ForemanMediaCompletionUseCase(commandStore, historyStore, mediaReadPort),
            new ForemanMediaArchiveUseCase(commandStore, historyStore, mediaReadPort));
    }

    private sealed class FakeNotificationPort : IOrderForemanNotificationPort
    {
        public List<Guid> PublishedOrderIds { get; } = [];

        public Task<OrdersRealtimeNotification> BuildWorkflowChanged(Guid orderId, CancellationToken ct)
        {
            PublishedOrderIds.Add(orderId);
            return Task.FromResult(new OrdersRealtimeNotification(
                0,
                orderId,
                OrdersRealtimeChangeKinds.Workflow,
                WorkflowVersion: null,
                WorkDocumentationFingerprint: null,
                OccurredAtUtc: "2026-01-01T00:00:00.0000000Z"));
        }
    }

    // Mirrors the real EfOrdersUnitOfWork contract: run the mutation, then build (and notionally append)
    // its notifications. The facade records order ids through FakeNotificationPort.BuildWorkflowChanged,
    // so notifications are built only on success — exactly as in production.
    private sealed class FakeOrdersUnitOfWork : IOrdersUnitOfWork
    {
        public async Task<TResult> ExecuteAtomicallyAsync<TResult>(
            Func<Task<TResult>> mutation,
            Func<TResult, Task<IReadOnlyList<OrdersRealtimeNotification>>> buildNotifications,
            CancellationToken ct)
        {
            var result = await mutation();
            await buildNotifications(result);
            return result;
        }
    }

    private sealed class FakeDuringObjectWritePort : IOrderForemanDuringObjectWritePort
    {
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
            => Task.CompletedTask;

        public Task MarkClientWarehouseObjectAsRegular(Guid orderId, Guid contractorAccountId, Guid warehouseObjectId, CancellationToken ct)
            => Task.CompletedTask;

        public Task<bool> DeleteClientWarehouseObject(Guid orderId, Guid contractorAccountId, Guid warehouseObjectId, CancellationToken ct)
            => Task.FromResult(false);

        public Task<string?> ReadCreatedByRole(Guid orderId, Guid contractorAccountId, Guid warehouseObjectId, CancellationToken ct)
            => Task.FromResult<string?>(null);
    }

    private sealed class FakeDuringTopologyReadPort : IOrderForemanDuringTopologyReadPort
    {
        public Task<ForemanDuringTopologySnapshot> Read(Guid orderId, CancellationToken ct)
            => Task.FromResult(ForemanDuringTopologySnapshot.Empty);
    }

    private sealed class FakeCroGasRequirementReadPort : IOrderForemanCroGasRequirementReadPort
    {
        public Task<bool> IsCroGasRequired(Guid orderId, CancellationToken ct)
            => Task.FromResult(false);
    }

    private sealed class FakeMediaStorage : IOrderForemanMediaStorage
    {
        public string BuildStoredPath(Guid orderId, string subdirectory, string fileName)
            => $"{orderId:N}/{subdirectory}/{fileName}";

        public string BuildMediaStoredPath(Guid orderId, string? context, string? objectId, string? shotKey, string fileName)
            => BuildStoredPath(orderId, context ?? "foreman-media", fileName);

        public bool IsPathWithinRoot(string storedPath)
            => true;

        public Task Save(string storedPath, Stream content, CancellationToken ct)
            => Task.CompletedTask;

        public Task TryDelete(string storedPath, CancellationToken ct)
            => Task.CompletedTask;

        public Task<Stream?> OpenReadIfSafe(string storedPath, CancellationToken ct)
            => Task.FromResult<Stream?>(null);
    }
}
