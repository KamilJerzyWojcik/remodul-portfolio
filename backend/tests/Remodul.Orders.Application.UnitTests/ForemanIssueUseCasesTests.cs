using System.Text.Json;
using Remodul.Orders.Application.UseCases.ForemanWorkflow;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Application.UnitTests;

public sealed class ForemanIssueUseCasesTests
{
    [Fact]
    public async Task Report_towar_issue_requires_at_least_one_photo()
    {
        var commandStore = new FakeOrderForemanCommandStore();
        var historyStore = new FakeOrderForemanHistoryStore();
        var useCases = new ForemanIssueUseCases(commandStore, historyStore);

        var result = await useCases.ReportTowarIssue(
            ForemanWorkflowTestData.OrderId,
            photosCount: 0,
            note: "missing",
            mutationId: "mutation-1",
            ForemanWorkflowTestData.ForemanActor,
            CancellationToken.None);

        var validation = Assert.IsType<OrdersUseCaseResult.Validation>(result);
        var output = JsonSerializer.SerializeToElement(validation.Output);
        Assert.Equal("VALIDATION_REQUIRED_FIELD", output.GetProperty("code").GetString());
        Assert.Equal("photosCount", output.GetProperty("fieldErrors")[0].GetProperty("field").GetString());
        Assert.Empty(historyStore.Appends);
        Assert.Equal(0, commandStore.SaveChangesCalls);
    }

    [Fact]
    public async Task Report_towar_issue_existing_report_is_idempotent_without_new_history()
    {
        var commandStore = new FakeOrderForemanCommandStore();
        var historyStore = new FakeOrderForemanHistoryStore();
        historyStore.ExistingEvents.Add((ForemanWorkflowTestData.OrderId, ForemanHistoryEventKind.IssueTowarReported));
        var useCases = new ForemanIssueUseCases(commandStore, historyStore);

        var result = await useCases.ReportTowarIssue(
            ForemanWorkflowTestData.OrderId,
            photosCount: 1,
            note: "already",
            mutationId: "mutation-1",
            ForemanWorkflowTestData.ForemanActor,
            CancellationToken.None);

        Assert.IsType<OrdersUseCaseResult.Success>(result);
        Assert.Empty(historyStore.Appends);
        Assert.Equal(0, commandStore.SaveChangesCalls);
    }

    [Fact]
    public async Task Report_scope_issue_duplicate_mutation_returns_existing_request_id_without_append()
    {
        var commandStore = new FakeOrderForemanCommandStore();
        var historyStore = new FakeOrderForemanHistoryStore();
        historyStore.PayloadByMutation[(ForemanWorkflowTestData.OrderId, ForemanHistoryEventKind.IssueScopeReported, "mutation-1")] =
            """{"requestId":"scope-existing"}""";
        var useCases = new ForemanIssueUseCases(commandStore, historyStore);

        var result = await useCases.ReportScopeIssue(
            ForemanWorkflowTestData.OrderId,
            scopeType: " Expand ",
            photosCount: 1,
            note: "duplicate",
            mutationId: " mutation-1 ",
            ForemanWorkflowTestData.ForemanActor,
            CancellationToken.None);

        var success = Assert.IsType<OrdersUseCaseResult.Success>(result);
        var output = JsonSerializer.SerializeToElement(success.Output);
        Assert.Equal("scope-existing", output.GetProperty("requestId").GetString());
        Assert.Empty(historyStore.Appends);
        Assert.Equal(0, commandStore.SaveChangesCalls);
    }

    [Fact]
    public async Task Report_scope_issue_appends_normalized_payload_and_saves()
    {
        var commandStore = new FakeOrderForemanCommandStore();
        var historyStore = new FakeOrderForemanHistoryStore();
        var useCases = new ForemanIssueUseCases(commandStore, historyStore);

        var result = await useCases.ReportScopeIssue(
            ForemanWorkflowTestData.OrderId,
            scopeType: " Expand ",
            photosCount: 2,
            note: "need larger scope",
            mutationId: " mutation-1 ",
            ForemanWorkflowTestData.ForemanActor,
            CancellationToken.None);

        var success = Assert.IsType<OrdersUseCaseResult.Success>(result);
        var output = JsonSerializer.SerializeToElement(success.Output);
        Assert.StartsWith("scope-", output.GetProperty("requestId").GetString(), StringComparison.Ordinal);

        var append = Assert.Single(historyStore.Appends);
        Assert.Equal(ForemanHistoryEventKind.IssueScopeReported, append.EventKind);
        Assert.Equal(ForemanWorkflowTestData.ForemanActor.RoleWire, append.ActorRole);
        Assert.Equal(1, commandStore.SaveChangesCalls);

        using var payload = JsonDocument.Parse(append.PayloadJson!);
        Assert.Equal("expand", payload.RootElement.GetProperty("scopeType").GetString());
        Assert.Equal(2, payload.RootElement.GetProperty("photosCount").GetInt32());
        Assert.Equal("need larger scope", payload.RootElement.GetProperty("note").GetString());
        Assert.Equal("mutation-1", payload.RootElement.GetProperty("mutationId").GetString());
    }

    [Fact]
    public async Task Report_scope_issue_outside_actor_assignment_returns_not_found()
    {
        var commandStore = new FakeOrderForemanCommandStore { IsInActorScope = false };
        var historyStore = new FakeOrderForemanHistoryStore();
        var useCases = new ForemanIssueUseCases(commandStore, historyStore);

        var result = await useCases.ReportScopeIssue(
            ForemanWorkflowTestData.OrderId,
            scopeType: "expand",
            photosCount: 1,
            note: null,
            mutationId: null,
            ForemanWorkflowTestData.ForemanActor,
            CancellationToken.None);

        var notFound = Assert.IsType<OrdersUseCaseResult.NotFound>(result);
        var output = JsonSerializer.SerializeToElement(notFound.Output);
        Assert.Equal("ORDER_ASSIGNMENT_NOT_FOUND", output.GetProperty("code").GetString());
        Assert.Equal([ForemanWorkflowTestData.OrderId], commandStore.ScopeCheckOrderIds);
        Assert.Empty(historyStore.Appends);
    }

    [Fact]
    public async Task Decide_scope_issue_missing_request_uses_request_id_metadata_lookup()
    {
        var commandStore = new FakeOrderForemanCommandStore();
        var historyStore = new FakeOrderForemanHistoryStore();
        var useCases = new ForemanIssueUseCases(commandStore, historyStore);

        var result = await useCases.DecideScopeIssue(
            ForemanWorkflowTestData.OrderId,
            requestId: " scope-1 ",
            decision: "approved",
            note: "ok",
            mutationId: "mutation-1",
            ForemanWorkflowTestData.CoordinatorActor,
            CancellationToken.None);

        var notFound = Assert.IsType<OrdersUseCaseResult.NotFound>(result);
        var output = JsonSerializer.SerializeToElement(notFound.Output);
        Assert.Equal("FOREMAN_SCOPE_REQUEST_NOT_FOUND", output.GetProperty("code").GetString());
        Assert.Contains(
            (ForemanWorkflowTestData.OrderId, ForemanHistoryEventKind.IssueScopeReported, "scope-1"),
            historyStore.RequestLookups);
        Assert.Empty(historyStore.Appends);
    }

    [Fact]
    public async Task Decide_scope_issue_appends_decision_when_request_exists()
    {
        var commandStore = new FakeOrderForemanCommandStore();
        var historyStore = new FakeOrderForemanHistoryStore();
        historyStore.ExistingRequests.Add((ForemanWorkflowTestData.OrderId, ForemanHistoryEventKind.IssueScopeReported, "scope-1"));
        var useCases = new ForemanIssueUseCases(commandStore, historyStore);

        var result = await useCases.DecideScopeIssue(
            ForemanWorkflowTestData.OrderId,
            requestId: " scope-1 ",
            decision: " Approved ",
            note: "approved by coordinator",
            mutationId: " mutation-1 ",
            ForemanWorkflowTestData.CoordinatorActor,
            CancellationToken.None);

        Assert.IsType<OrdersUseCaseResult.Success>(result);

        var append = Assert.Single(historyStore.Appends);
        Assert.Equal(ForemanHistoryEventKind.IssueScopeDecided, append.EventKind);
        Assert.Equal(1, commandStore.SaveChangesCalls);

        using var payload = JsonDocument.Parse(append.PayloadJson!);
        Assert.Equal("scope-1", payload.RootElement.GetProperty("requestId").GetString());
        Assert.Equal("approved", payload.RootElement.GetProperty("decision").GetString());
        Assert.Equal("approved by coordinator", payload.RootElement.GetProperty("note").GetString());
        Assert.Equal("mutation-1", payload.RootElement.GetProperty("mutationId").GetString());
    }
}
