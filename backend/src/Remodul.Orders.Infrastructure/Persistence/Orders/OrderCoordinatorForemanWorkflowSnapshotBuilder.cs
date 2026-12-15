using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

internal static class OrderCoordinatorForemanWorkflowSnapshotBuilder
{
    private const string NotStarted = "not_started";
    private const string InProgress = "in_progress";
    private const string PendingReview = "pending_review";
    private const string Approved = "approved";
    private const string RevisionRequested = "revision_requested";
    private const string Blocked = "blocked";
    private const string Complete = "complete";

    public static async Task<OrderCoordinatorForemanWorkflowSnapshotResponse> Build(
        DbContext db,
        IOrderForemanHistoryStore historyStore,
        OrderCroGasCompletionStateReader croGasCompletionStateReader,
        Guid orderId,
        CancellationToken ct)
    {
        var workflowEntity = await db.Set<OrderV2ForemanWorkflowStateEntity>()
            .AsNoTracking()
            .SingleOrDefaultAsync(x => x.OrderId == orderId, ct);
        var workflow = workflowEntity is null
            ? OrderForemanWorkflowStateMachine.CreateDefault()
            : OrderForemanWorkflowStateStore.ToState(workflowEntity);

        var beforeAttempts = await BeforeAttemptHistoryBuilder.Build(historyStore, orderId, ct);
        var afterAttempts = await AfterAttemptHistoryBuilder.Build(historyStore, orderId, ct);
        var latestBefore = beforeAttempts.OrderByDescending(x => x.AttemptNumber).FirstOrDefault();
        var latestAfter = afterAttempts.OrderByDescending(x => x.AttemptNumber).FirstOrDefault();
        var latestDuringCompleted = await historyStore.FindLatestEventPayload(
            orderId,
            [ForemanHistoryEventKind.DuringCompleted],
            ct);

        var before = BuildBefore(workflow, latestBefore);
        var objectsCount = await CountDuringObjects(historyStore, orderId, latestDuringCompleted, ct);
        var duringStatus = ResolveDuringStatus(workflow, before.Status, objectsCount, latestDuringCompleted);
        var croGasState = await croGasCompletionStateReader.Read(orderId, ct);
        var during = new OrderCoordinatorForemanDuringStepSnapshotResponse(
            Status: duringStatus,
            ObjectsCount: objectsCount,
            CroStatus: croGasState.Status,
            CroQuantityKg: croGasState.QuantityKg,
            CroQuantityPresent: croGasState.QuantityPresent,
            CroNameplatePhotoPresent: croGasState.NameplatePhotoPresent,
            CroScaleWithCylinderPhotoPresent: croGasState.ScaleWithCylinderPhotoPresent,
            CompletedAt: latestDuringCompleted?.OccurredAt.ToString("O"));
        var after = BuildAfter(workflow, latestAfter, duringStatus);

        return new OrderCoordinatorForemanWorkflowSnapshotResponse(
            Before: before,
            During: during,
            After: after,
            Blockers: BuildBlockers(workflow, before.Status, during.Status, after.Status));
    }

    private static OrderCoordinatorForemanEvidenceStepSnapshotResponse BuildBefore(
        OrderForemanWorkflowState workflow,
        BeforeAttemptHistoryItem? latestAttempt)
    {
        if (latestAttempt is not null)
        {
            return new OrderCoordinatorForemanEvidenceStepSnapshotResponse(
                Status: latestAttempt.Status switch
                {
                    "pending" => PendingReview,
                    "approved" => Approved,
                    "rejected" => RevisionRequested,
                    _ => NotStarted,
                },
                PhotosCount: latestAttempt.Photos.Count,
                SubmittedAt: latestAttempt.SubmittedAt.ToString("O"),
                DecidedAt: latestAttempt.DecidedAt?.ToString("O"),
                DecidedByRole: latestAttempt.DecidedByRole,
                DecisionNote: latestAttempt.DecisionNote);
        }

        var status = workflow.BeforeApprovalState switch
        {
            ForemanApprovalState.Pending => PendingReview,
            ForemanApprovalState.Approved => Approved,
            ForemanApprovalState.Rejected => RevisionRequested,
            _ => workflow.BeforeStatus switch
            {
                ForemanWorkflowStepStatus.Submitted => PendingReview,
                ForemanWorkflowStepStatus.Confirmed => Approved,
                ForemanWorkflowStepStatus.InProgress => InProgress,
                _ => NotStarted,
            },
        };

        return new OrderCoordinatorForemanEvidenceStepSnapshotResponse(
            Status: status,
            PhotosCount: 0,
            SubmittedAt: workflow.BeforeSubmittedAt?.ToString("O"),
            DecidedAt: workflow.BeforeApprovedAt?.ToString("O"),
            DecidedByRole: workflow.BeforeApprovedByRole.HasValue
                ? OrdersRoleMapper.ToWire(workflow.BeforeApprovedByRole.Value)
                : null,
            DecisionNote: null);
    }

    private static OrderCoordinatorForemanEvidenceStepSnapshotResponse BuildAfter(
        OrderForemanWorkflowState workflow,
        AfterAttemptHistoryItem? latestAttempt,
        string duringStatus)
    {
        if (latestAttempt is not null)
        {
            return new OrderCoordinatorForemanEvidenceStepSnapshotResponse(
                Status: latestAttempt.Status switch
                {
                    "pending" => PendingReview,
                    "approved" => Approved,
                    "rejected" => RevisionRequested,
                    _ => NotStarted,
                },
                PhotosCount: latestAttempt.Photos.Count,
                SubmittedAt: latestAttempt.SubmittedAt.ToString("O"),
                DecidedAt: latestAttempt.DecidedAt?.ToString("O"),
                DecidedByRole: latestAttempt.DecidedByRole,
                DecisionNote: latestAttempt.DecisionNote);
        }

        var status = workflow.AfterStatus switch
        {
            ForemanWorkflowStepStatus.Submitted => PendingReview,
            ForemanWorkflowStepStatus.Confirmed => Approved,
            ForemanWorkflowStepStatus.InProgress => InProgress,
            _ => duringStatus == Complete ? NotStarted : Blocked,
        };

        return new OrderCoordinatorForemanEvidenceStepSnapshotResponse(
            Status: status,
            PhotosCount: 0,
            SubmittedAt: null,
            DecidedAt: null,
            DecidedByRole: null,
            DecisionNote: null);
    }

    private static string ResolveDuringStatus(
        OrderForemanWorkflowState workflow,
        string beforeStatus,
        int objectsCount,
        ForemanHistoryEventPayloadEntry? latestDuringCompleted)
    {
        if (workflow.DuringStatus == ForemanWorkflowStepStatus.Confirmed || latestDuringCompleted is not null)
            return Complete;

        if (beforeStatus != Approved)
            return Blocked;

        return workflow.CurrentStep == ForemanWorkflowStep.During || workflow.DuringStatus == ForemanWorkflowStepStatus.InProgress || objectsCount > 0
            ? InProgress
            : NotStarted;
    }

    private static IReadOnlyList<string> BuildBlockers(
        OrderForemanWorkflowState workflow,
        string beforeStatus,
        string duringStatus,
        string afterStatus)
    {
        if (beforeStatus == PendingReview)
            return ["FOREMAN_BEFORE_DECISION_REQUIRED"];
        if (beforeStatus != Approved)
            return ["FOREMAN_BEFORE_REQUIRED"];
        if (duringStatus != Complete)
            return ["FOREMAN_DURING_REQUIRED"];
        if (afterStatus == PendingReview)
            return ["FOREMAN_AFTER_DECISION_REQUIRED"];
        if (afterStatus != Approved)
            return ["FOREMAN_AFTER_REQUIRED"];
        if (workflow.CurrentStep != ForemanWorkflowStep.Done)
            return ["FOREMAN_FINALIZATION_REQUIRED"];

        return [];
    }

    private static async Task<int> CountDuringObjects(
        IOrderForemanHistoryStore historyStore,
        Guid orderId,
        ForemanHistoryEventPayloadEntry? latestDuringCompleted,
        CancellationToken ct)
    {
        if (latestDuringCompleted is not null)
        {
            var completedCount = CountObjectsInCompletedPayload(latestDuringCompleted.PayloadJson);
            if (completedCount > 0)
                return completedCount;
        }

        var objectEntries = await historyStore.FindPayloads(orderId, ForemanHistoryEventKind.DuringObjectUpserted, ct);
        return objectEntries
            .Select(entry => ReadString(entry.PayloadJson, "objectId"))
            .Where(value => !string.IsNullOrWhiteSpace(value))
            .Distinct(StringComparer.Ordinal)
            .Count();
    }

    private static int CountObjectsInCompletedPayload(string? payloadJson)
    {
        if (string.IsNullOrWhiteSpace(payloadJson))
            return 0;

        try
        {
            using var document = JsonDocument.Parse(payloadJson);
            return document.RootElement.TryGetProperty("objects", out var objects)
                   && objects.ValueKind == JsonValueKind.Array
                ? objects.GetArrayLength()
                : 0;
        }
        catch (JsonException)
        {
            return 0;
        }
    }

    private static string? ReadString(string? payloadJson, string propertyName)
    {
        if (string.IsNullOrWhiteSpace(payloadJson))
            return null;

        try
        {
            using var document = JsonDocument.Parse(payloadJson);
            return document.RootElement.TryGetProperty(propertyName, out var property)
                   && property.ValueKind == JsonValueKind.String
                ? property.GetString()
                : null;
        }
        catch (JsonException)
        {
            return null;
        }
    }

}
