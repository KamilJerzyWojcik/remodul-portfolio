using System.Text.Json;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.ForemanWorkflow;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Application.UnitTests;

public sealed class ForemanWorkflowUseCasesTests
{
    [Fact]
    public async Task Start_before_appends_history_applies_state_and_saves()
    {
        var commandStore = new FakeOrderForemanCommandStore();
        var historyStore = new FakeOrderForemanHistoryStore();
        var useCases = CreateUseCases(commandStore, historyStore);

        var result = await useCases.StartBefore(
            ForemanWorkflowTestData.OrderId,
            mutationId: " mutation-1 ",
            ForemanWorkflowTestData.ForemanActor,
            CancellationToken.None);

        Assert.IsType<OrdersUseCaseResult.Success>(result);
        var append = Assert.Single(historyStore.Appends);
        Assert.Equal(ForemanHistoryEventKind.BeforeStarted, append.EventKind);
        Assert.Equal(ForemanWorkflowTestData.ForemanActor.RoleWire, append.ActorRole);
        Assert.Equal(ForemanWorkflowTestData.ForemanActor.AccountId, append.ActorAccountId);

        using var payload = JsonDocument.Parse(append.PayloadJson!);
        Assert.Equal(ForemanWorkflowTestData.ForemanActor.RoleWire, payload.RootElement.GetProperty("startedBy").GetString());
        Assert.Equal("mutation-1", payload.RootElement.GetProperty("mutationId").GetString());

        var applied = Assert.Single(commandStore.AppliedWorkflowStates);
        Assert.Equal(ForemanWorkflowTestData.OrderId, applied.OrderId);
        Assert.Equal(ForemanWorkflowStepStatus.InProgress, applied.State.BeforeStatus);
        Assert.Equal(ForemanWorkflowStep.Before, applied.State.CurrentStep);
        Assert.Equal(1, commandStore.SaveChangesCalls);
    }

    [Fact]
    public async Task Start_before_duplicate_mutation_is_idempotent_without_append()
    {
        var commandStore = new FakeOrderForemanCommandStore();
        var historyStore = new FakeOrderForemanHistoryStore();
        historyStore.ExistingMutations.Add((ForemanWorkflowTestData.OrderId, ForemanHistoryEventKind.BeforeStarted, "mutation-1"));
        var useCases = CreateUseCases(commandStore, historyStore);

        var result = await useCases.StartBefore(
            ForemanWorkflowTestData.OrderId,
            mutationId: " mutation-1 ",
            ForemanWorkflowTestData.ForemanActor,
            CancellationToken.None);

        Assert.IsType<OrdersUseCaseResult.Success>(result);
        Assert.Empty(historyStore.Appends);
        Assert.Empty(commandStore.AppliedWorkflowStates);
        Assert.Equal(0, commandStore.SaveChangesCalls);
    }

    [Fact]
    public async Task Start_before_already_started_is_idempotent_without_append()
    {
        var commandStore = new FakeOrderForemanCommandStore
        {
            WorkflowState = OrderForemanWorkflowStateMachine.ApplyBeforeStarted(
                OrderForemanWorkflowStateMachine.CreateDefault(),
                DateTimeOffset.UtcNow),
        };
        var historyStore = new FakeOrderForemanHistoryStore();
        var useCases = CreateUseCases(commandStore, historyStore);

        var result = await useCases.StartBefore(
            ForemanWorkflowTestData.OrderId,
            mutationId: "mutation-1",
            ForemanWorkflowTestData.ForemanActor,
            CancellationToken.None);

        Assert.IsType<OrdersUseCaseResult.Success>(result);
        Assert.Empty(historyStore.Appends);
        Assert.Empty(commandStore.AppliedWorkflowStates);
        Assert.Equal(0, commandStore.SaveChangesCalls);
    }

    [Fact]
    public async Task Start_before_outside_actor_assignment_returns_not_found()
    {
        var commandStore = new FakeOrderForemanCommandStore { IsInActorScope = false };
        var historyStore = new FakeOrderForemanHistoryStore();
        var useCases = CreateUseCases(commandStore, historyStore);

        var result = await useCases.StartBefore(
            ForemanWorkflowTestData.OrderId,
            mutationId: "mutation-1",
            ForemanWorkflowTestData.ForemanActor,
            CancellationToken.None);

        var notFound = Assert.IsType<OrdersUseCaseResult.NotFound>(result);
        var output = JsonSerializer.SerializeToElement(notFound.Output);
        Assert.Equal("ORDER_ASSIGNMENT_NOT_FOUND", output.GetProperty("code").GetString());
        Assert.Equal([ForemanWorkflowTestData.OrderId], commandStore.ScopeCheckOrderIds);
        Assert.Empty(historyStore.Appends);
    }

    [Fact]
    public async Task Submit_before_appends_snapshot_applies_state_saves_and_notifies_partner()
    {
        var commandStore = new FakeOrderForemanCommandStore
        {
            WorkflowState = OrderForemanWorkflowStateMachine.ApplyBeforeStarted(
                OrderForemanWorkflowStateMachine.CreateDefault(),
                DateTimeOffset.UtcNow),
        };
        var historyStore = new FakeOrderForemanHistoryStore();
        var mediaReadPort = new FakeOrderForemanMediaReadPort();
        mediaReadPort.ActiveCompletedMedia.AddRange(
        [
            Media("media-3", "before", "client-3", tagValue: "Tabliczka"),
            Media("media-1", "before", "client-1", tagValue: "Lewo"),
            Media("media-2", "before", "client-2", tagValue: "Prawo"),
        ]);
        var notifications = new FakeOrderForemanActionNotificationPort();
        var useCases = CreateUseCases(commandStore, historyStore, mediaReadPort, notifications);

        var result = await useCases.SubmitBefore(
            ForemanWorkflowTestData.OrderId,
            [" client-2 ", "client-1", "client-3", "client-1"],
            mutationId: " mutation-1 ",
            ForemanWorkflowTestData.ForemanActor,
            CancellationToken.None);

        Assert.IsType<OrdersUseCaseResult.Success>(result);
        var append = Assert.Single(historyStore.Appends);
        Assert.Equal(ForemanHistoryEventKind.BeforeSubmitted, append.EventKind);
        using var payload = JsonDocument.Parse(append.PayloadJson!);
        Assert.Equal("mutation-1", payload.RootElement.GetProperty("mutationId").GetString());
        Assert.Equal(["client-1", "client-2", "client-3"], payload.RootElement.GetProperty("activeClientMediaIds").EnumerateArray().Select(x => x.GetString()!).ToArray());
        Assert.Equal(3, payload.RootElement.GetProperty("snapshotPhotos").GetArrayLength());
        Assert.Equal(ForemanWorkflowStepStatus.Submitted, commandStore.WorkflowState.BeforeStatus);
        Assert.Equal(ForemanApprovalState.Pending, commandStore.WorkflowState.BeforeApprovalState);
        Assert.Equal(1, commandStore.SaveChangesCalls);
        Assert.Equal([(ForemanWorkflowTestData.OrderId, historyStore.LastAppendId, "before")], notifications.PartnerReviewPending);
    }

    [Fact]
    public async Task Submit_before_duplicate_mutation_is_idempotent_without_append_or_notification()
    {
        var commandStore = new FakeOrderForemanCommandStore();
        var historyStore = new FakeOrderForemanHistoryStore();
        historyStore.ExistingMutations.Add((ForemanWorkflowTestData.OrderId, ForemanHistoryEventKind.BeforeSubmitted, "mutation-1"));
        var notifications = new FakeOrderForemanActionNotificationPort();
        var useCases = CreateUseCases(commandStore, historyStore, actionNotifications: notifications);

        var result = await useCases.SubmitBefore(
            ForemanWorkflowTestData.OrderId,
            ["client-1"],
            "mutation-1",
            ForemanWorkflowTestData.ForemanActor,
            CancellationToken.None);

        Assert.IsType<OrdersUseCaseResult.Success>(result);
        Assert.Empty(historyStore.Appends);
        Assert.Equal(0, commandStore.SaveChangesCalls);
        Assert.Empty(notifications.PartnerReviewPending);
    }

    [Fact]
    public async Task Submit_after_requires_confirmed_during_step()
    {
        var useCases = CreateUseCases(new FakeOrderForemanCommandStore(), new FakeOrderForemanHistoryStore());

        var result = await useCases.SubmitAfter(
            ForemanWorkflowTestData.OrderId,
            ["client-1", "client-2"],
            "mutation-1",
            ForemanWorkflowTestData.ForemanActor,
            CancellationToken.None);

        Assert.IsType<OrdersUseCaseResult.Conflict>(result);
    }

    [Fact]
    public async Task Submit_after_appends_snapshot_and_notifies_partner_when_during_is_confirmed()
    {
        var commandStore = new FakeOrderForemanCommandStore
        {
            WorkflowState = OrderForemanWorkflowStateMachine.ApplyDuringCompleted(
                OrderForemanWorkflowStateMachine.ApplyBeforeDecision(
                    OrderForemanWorkflowStateMachine.ApplyBeforeSubmitted(
                        OrderForemanWorkflowStateMachine.CreateDefault(),
                        DateTimeOffset.UtcNow),
                    ForemanWorkflowTestData.PartnerActor.Role,
                    ForemanDecision.Approved,
                    DateTimeOffset.UtcNow),
                DateTimeOffset.UtcNow),
        };
        var historyStore = new FakeOrderForemanHistoryStore();
        var mediaReadPort = new FakeOrderForemanMediaReadPort();
        mediaReadPort.ActiveCompletedMedia.AddRange(
        [
            Media("after-1", "after", "after-client-1"),
            Media("after-2", "after", "after-client-2"),
        ]);
        var notifications = new FakeOrderForemanActionNotificationPort();
        var useCases = CreateUseCases(commandStore, historyStore, mediaReadPort, notifications);

        var result = await useCases.SubmitAfter(
            ForemanWorkflowTestData.OrderId,
            ["after-client-2", "after-client-1"],
            "mutation-2",
            ForemanWorkflowTestData.ForemanActor,
            CancellationToken.None);

        Assert.IsType<OrdersUseCaseResult.Success>(result);
        var append = Assert.Single(historyStore.Appends);
        Assert.Equal(ForemanHistoryEventKind.AfterSubmitted, append.EventKind);
        Assert.Equal(ForemanWorkflowStepStatus.Submitted, commandStore.WorkflowState.AfterStatus);
        Assert.Equal(1, commandStore.SaveChangesCalls);
        Assert.Equal([(ForemanWorkflowTestData.OrderId, historyStore.LastAppendId, "after")], notifications.PartnerReviewPending);
    }

    [Fact]
    public async Task Decide_before_reject_requires_note()
    {
        var useCases = CreateUseCases(new FakeOrderForemanCommandStore(), new FakeOrderForemanHistoryStore());

        var result = await useCases.DecideBefore(
            ForemanWorkflowTestData.OrderId,
            "rejected",
            note: " ",
            mutationId: "mutation-1",
            ForemanWorkflowTestData.PartnerActor,
            CancellationToken.None);

        var validation = Assert.IsType<OrdersUseCaseResult.Validation>(result);
        var output = JsonSerializer.SerializeToElement(validation.Output);
        Assert.Equal("VALIDATION_REQUIRED_FIELD", output.GetProperty("code").GetString());
    }

    [Fact]
    public async Task Decide_before_invalid_live_decision_returns_validation_without_fallback()
    {
        var commandStore = new FakeOrderForemanCommandStore
        {
            WorkflowState = OrderForemanWorkflowStateMachine.ApplyBeforeSubmitted(
                OrderForemanWorkflowStateMachine.CreateDefault(),
                DateTimeOffset.UtcNow),
        };
        var historyStore = new FakeOrderForemanHistoryStore();
        var useCases = CreateUseCases(commandStore, historyStore);

        var result = await useCases.DecideBefore(
            ForemanWorkflowTestData.OrderId,
            "maybe",
            note: "not approved",
            mutationId: "mutation-1",
            ForemanWorkflowTestData.PartnerActor,
            CancellationToken.None);

        var validation = Assert.IsType<OrdersUseCaseResult.Validation>(result);
        var output = JsonSerializer.SerializeToElement(validation.Output);
        Assert.Equal("VALIDATION_REQUIRED_FIELD", output.GetProperty("code").GetString());
        Assert.Empty(historyStore.Appends);
        Assert.Equal(ForemanWorkflowStepStatus.Submitted, commandStore.WorkflowState.BeforeStatus);
        Assert.Equal(ForemanApprovalState.Pending, commandStore.WorkflowState.BeforeApprovalState);
        Assert.Equal(0, commandStore.SaveChangesCalls);
    }

    [Fact]
    public async Task Decide_before_approved_applies_state_saves_and_notifies_foreman()
    {
        var commandStore = new FakeOrderForemanCommandStore
        {
            WorkflowState = OrderForemanWorkflowStateMachine.ApplyBeforeSubmitted(
                OrderForemanWorkflowStateMachine.CreateDefault(),
                DateTimeOffset.UtcNow),
        };
        var historyStore = new FakeOrderForemanHistoryStore();
        var notifications = new FakeOrderForemanActionNotificationPort();
        var useCases = CreateUseCases(commandStore, historyStore, actionNotifications: notifications);

        var result = await useCases.DecideBefore(
            ForemanWorkflowTestData.OrderId,
            " approved ",
            note: null,
            mutationId: " mutation-1 ",
            ForemanWorkflowTestData.PartnerActor,
            CancellationToken.None);

        Assert.IsType<OrdersUseCaseResult.Success>(result);
        var append = Assert.Single(historyStore.Appends);
        Assert.Equal(ForemanHistoryEventKind.BeforePartnerDecided, append.EventKind);
        Assert.Equal(ForemanWorkflowStepStatus.Confirmed, commandStore.WorkflowState.BeforeStatus);
        Assert.Equal(ForemanWorkflowStep.During, commandStore.WorkflowState.CurrentStep);
        Assert.Equal([(ForemanWorkflowTestData.OrderId, historyStore.LastAppendId, "before", "approved")], notifications.ForemanDecisions);
    }

    [Fact]
    public async Task Decide_after_approved_notifies_foreman_and_warehouseman()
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
        var notifications = new FakeOrderForemanActionNotificationPort();
        var useCases = CreateUseCases(commandStore, historyStore, actionNotifications: notifications);

        var result = await useCases.DecideAfter(
            ForemanWorkflowTestData.OrderId,
            "approved",
            note: null,
            mutationId: "mutation-1",
            ForemanWorkflowTestData.PartnerActor,
            CancellationToken.None);

        Assert.IsType<OrdersUseCaseResult.Success>(result);
        var append = Assert.Single(historyStore.Appends);
        Assert.Equal(ForemanHistoryEventKind.AfterPartnerDecided, append.EventKind);
        Assert.Equal(ForemanWorkflowStepStatus.Confirmed, commandStore.WorkflowState.AfterStatus);
        Assert.Equal([(ForemanWorkflowTestData.OrderId, historyStore.LastAppendId, "after", "approved")], notifications.ForemanDecisions);
        Assert.Equal([(ForemanWorkflowTestData.OrderId, historyStore.LastAppendId)], notifications.WarehousemanReceiptReady);
    }

    [Fact]
    public async Task Finalize_after_requires_confirmed_after_status_and_marks_done()
    {
        var commandStore = new FakeOrderForemanCommandStore
        {
            WorkflowState = OrderForemanWorkflowStateMachine.ApplyAfterDecision(
                OrderForemanWorkflowStateMachine.ApplyAfterSubmitted(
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
                ForemanDecision.Approved,
                DateTimeOffset.UtcNow),
        };
        var historyStore = new FakeOrderForemanHistoryStore();
        var useCases = CreateUseCases(commandStore, historyStore);

        var result = await useCases.FinalizeAfter(
            ForemanWorkflowTestData.OrderId,
            "mutation-1",
            ForemanWorkflowTestData.ForemanActor,
            CancellationToken.None);

        Assert.IsType<OrdersUseCaseResult.Success>(result);
        Assert.Equal(ForemanHistoryEventKind.AfterFinalized, Assert.Single(historyStore.Appends).EventKind);
        Assert.Equal(ForemanWorkflowStep.Done, commandStore.WorkflowState.CurrentStep);
        Assert.Equal(1, commandStore.SaveChangesCalls);
    }

    private static ForemanWorkflowUseCases CreateUseCases(
        FakeOrderForemanCommandStore commandStore,
        FakeOrderForemanHistoryStore historyStore,
        FakeOrderForemanMediaReadPort? mediaReadPort = null,
        FakeOrderForemanActionNotificationPort? actionNotifications = null)
        => new(
            commandStore,
            historyStore,
            mediaReadPort ?? new FakeOrderForemanMediaReadPort(),
            actionNotifications ?? new FakeOrderForemanActionNotificationPort());

    private static ForemanCompletedMediaSnapshot Media(
        string mediaId,
        string context,
        string clientMediaId,
        string? tagValue = null)
        => new(
            mediaId,
            context,
            ObjectId: null,
            ShotKey: null,
            ClientMediaId: clientMediaId,
            TagKind: tagValue is null ? null : "position",
            TagValue: tagValue,
            AdditionalTags: [],
            StoredPath: $"orders/{ForemanWorkflowTestData.OrderId:D}/{mediaId}.jpg",
            ContentType: "image/jpeg",
            Size: 123,
            CompletedAt: DateTimeOffset.UtcNow);
}
