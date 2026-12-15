using System.Net;
using System.Net.Http.Json;

namespace Remodul.Api.IntegrationTests;

public sealed partial class OrdersV2FlowTests
{
    [Fact]
    public async Task Before_submit_exposes_pending_confirm_before_actions_to_coordinator_workflow()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        var foremanToken = await Login(seeded.SubcontractorLogin, "HASLO5");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);
        using var foremanClient = CreateAuthedClient(foremanToken);

        await EnsureActiveContract(seeded, templateDayOfWeek: 2, leadTimeDays: 7);

        var orderId = await CreatePartnerExecutionOrder(
            seeded,
            specialistClient,
            coordinatorClient,
            "Warszawa, ul. Confirm Before 25",
            "SAP-PARTNER-CONFIRM-BEFORE",
            seedPendingBeforeReview: false);

        var assignSubcontractor = await coordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/subcontractor-assignment",
            new
            {
                subcontractorId = seeded.SubcontractorId,
            });
        Assert.Equal(HttpStatusCode.OK, assignSubcontractor.StatusCode);

        var beforePhotos = await Task.WhenAll(
            UploadCompletedForemanMedia(foremanClient, orderId, "before", $"before-confirm-{Guid.NewGuid():N}"),
            UploadCompletedForemanMedia(foremanClient, orderId, "before", $"before-confirm-{Guid.NewGuid():N}"),
            UploadCompletedForemanMedia(foremanClient, orderId, "before", $"before-confirm-{Guid.NewGuid():N}"));

        var submit = await foremanClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/foreman-workflow/before/submit",
            CreateBeforeSubmitRequest(beforePhotos, $"before-submit-{Guid.NewGuid():N}"));
        Assert.Equal(HttpStatusCode.OK, submit.StatusCode);

        var coordinatorWorkflow = await coordinatorClient.GetFromJsonAsync<CoordinatorForemanWorkflowContractResponse>(
            $"/api/orders-v2/orders/{orderId}/foreman-workflow");
        Assert.NotNull(coordinatorWorkflow);
        Assert.Equal("pending", coordinatorWorkflow.BeforeApproval.State);
        Assert.Equal("before", coordinatorWorkflow.WorkflowProgress.CurrentStep);
        Assert.Contains("confirm_before", coordinatorWorkflow.WorkflowProgress.AvailableActions);

        var beforeStep = Assert.Single(coordinatorWorkflow.WorkflowProgress.Steps, step => step.StepId == "before");
        Assert.Equal("submitted", beforeStep.Status);
        Assert.True(beforeStep.CanOpen);
        Assert.Contains("confirm", beforeStep.AvailableActions);
    }

    [Fact]
    public async Task After_submit_exposes_pending_confirm_and_reject_after_actions_to_coordinator_workflow()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        await EnsureActiveContract(seeded, templateDayOfWeek: 2, leadTimeDays: 7);

        var orderId = await CreatePartnerExecutionOrder(
            seeded,
            specialistClient,
            coordinatorClient,
            "Warszawa, ul. Confirm After 25",
            "SAP-PARTNER-CONFIRM-AFTER",
            seedPendingBeforeReview: false);

        var seedPendingWorkDocumentation = await _fixture.Client.PostAsync(
            $"/api/test/orders-v2/orders/{orderId}/seed-deferred-foreman-cro-work-documentation",
            content: null);
        Assert.Equal(HttpStatusCode.NoContent, seedPendingWorkDocumentation.StatusCode);

        var coordinatorWorkflow = await coordinatorClient.GetFromJsonAsync<CoordinatorForemanWorkflowContractResponse>(
            $"/api/orders-v2/orders/{orderId}/foreman-workflow");
        Assert.NotNull(coordinatorWorkflow);
        Assert.Equal("pending", coordinatorWorkflow.AfterPartnerConfirmation.Status);
        Assert.Equal("after", coordinatorWorkflow.WorkflowProgress.CurrentStep);
        Assert.Contains("confirm_after", coordinatorWorkflow.WorkflowProgress.AvailableActions);
        Assert.Contains("reject_after", coordinatorWorkflow.WorkflowProgress.AvailableActions);

        var afterStep = Assert.Single(coordinatorWorkflow.WorkflowProgress.Steps, step => step.StepId == "after");
        Assert.Equal("submitted", afterStep.Status);
        Assert.True(afterStep.CanOpen);
        Assert.Contains("confirm", afterStep.AvailableActions);
        Assert.Contains("reject", afterStep.AvailableActions);
    }

    private sealed record CoordinatorForemanWorkflowContractResponse(
        Guid OrderId,
        CoordinatorBeforeApprovalResponse BeforeApproval,
        CoordinatorAfterConfirmationResponse AfterPartnerConfirmation,
        CoordinatorWorkflowProgressResponse WorkflowProgress);

    private sealed record CoordinatorBeforeApprovalResponse(
        string State,
        string? SubmittedAt,
        string? ApprovedByRole,
        string? ApprovedAt);

    private sealed record CoordinatorAfterConfirmationResponse(
        string Status,
        string? SentAt,
        string? ConfirmedAt,
        string? DecisionNote,
        string? ApprovedByRole);

    private sealed record CoordinatorWorkflowProgressResponse(
        int Version,
        string CurrentStep,
        List<CoordinatorWorkflowProgressStepResponse> Steps,
        List<string> AvailableActions);

    private sealed record CoordinatorWorkflowProgressStepResponse(
        string StepId,
        string Status,
        bool CanOpen,
        List<string> AvailableActions);
}
