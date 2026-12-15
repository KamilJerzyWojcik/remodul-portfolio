using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

internal sealed record ForemanWorkflowProjection(
        string ForemanWorkflowStatus,
        OrderForemanPartnerContactResponse? PartnerContact,
        string ForemanCompletionState,
        OrderForemanBeforePartnerConfirmationResponse BeforePartnerConfirmation,
        OrderForemanAfterPartnerConfirmationResponse AfterPartnerConfirmation,
        OrderForemanBeforeApprovalResponse BeforeApproval,
        OrderForemanWorkflowStepStatusesResponse StepStatuses,
        OrderForemanWorkflowProgressResponse WorkflowProgress,
        ForemanWorkflowStatusInfo StatusInfo,
        OrderForemanWorkflowDuringCompletionResponse DuringCompletion,
        OrderForemanWorkflowCroGasResponse CroGas,
        OrderForemanWorkflowMediaSummaryResponse MediaSummary,
        OrderForemanBeforeAttemptResponse? LatestBeforeAttempt,
        List<OrderForemanBeforeAttemptResponse> BeforeAttempts,
        OrderForemanBeforeDraftResponse? BeforeDraft,
        OrderForemanAfterAttemptResponse? LatestAfterAttempt,
        List<OrderForemanAfterAttemptResponse> AfterAttempts,
        OrderForemanAfterDraftResponse? AfterDraft,
        List<OrderForemanWorkflowStepPhotoResponse> BeforePhotos,
        List<OrderForemanWorkflowStepPhotoResponse> AfterPhotos,
        List<OrderForemanWorkflowDuringObjectResponse> DuringObjects,
        List<OrderForemanWorkflowAdditionalNoteResponse> AdditionalNotes);

internal sealed record OrderForemanWorkflowResponse(
        Guid OrderId,
        string ForemanWorkflowStatus,
        OrderForemanPartnerContactResponse? PartnerContact,
        OrderForemanWorkflowStepStatusesResponse StepStatuses,
        string NextAction,
        string ForemanCompletionState,
        OrderForemanBeforePartnerConfirmationResponse BeforePartnerConfirmation,
        OrderForemanAfterPartnerConfirmationResponse AfterPartnerConfirmation,
        OrderForemanBeforeApprovalResponse BeforeApproval,
        OrderForemanWorkflowProgressResponse WorkflowProgress,
        OrderForemanWorkflowDuringCompletionResponse DuringCompletion,
        OrderForemanWorkflowCroGasResponse CroGas,
        OrderForemanWorkflowMediaSummaryResponse MediaSummary,
        OrderForemanBeforeAttemptResponse? LatestBeforeAttempt,
        List<OrderForemanBeforeAttemptResponse> BeforeAttempts,
        OrderForemanBeforeDraftResponse? BeforeDraft,
        OrderForemanAfterAttemptResponse? LatestAfterAttempt,
        List<OrderForemanAfterAttemptResponse> AfterAttempts,
        OrderForemanAfterDraftResponse? AfterDraft,
        List<OrderForemanWorkflowStepPhotoResponse> BeforePhotos,
        List<OrderForemanWorkflowStepPhotoResponse> AfterPhotos,
        List<OrderForemanWorkflowDuringObjectResponse> DuringObjects,
        List<OrderForemanWorkflowAdditionalNoteResponse> AdditionalNotes);

internal sealed record OrderForemanPartnerContactResponse(
        string? FullName,
        string? Phone);

internal sealed record OrderForemanWorkflowStatusResponse(
        Guid OrderId,
        string ForemanWorkflowStatus,
        string NextAction,
        string ForemanCompletionState,
        OrderForemanBeforePartnerConfirmationResponse BeforePartnerConfirmation,
        OrderForemanAfterPartnerConfirmationResponse AfterPartnerConfirmation,
        OrderForemanBeforeApprovalResponse BeforeApproval,
        OrderForemanWorkflowProgressResponse WorkflowProgress,
        string? WaitingOwner,
        string? WaitingReason,
        int? WaitingSlaMinutes);

internal sealed record OrderForemanBeforePartnerConfirmationResponse(
        string Status,
        string? SentAt,
        string? ConfirmedAt,
        string? DecisionNote);

internal sealed record OrderForemanAfterPartnerConfirmationResponse(
        string Status,
        string? SentAt,
        string? ConfirmedAt,
        string? DecisionNote,
        string? ApprovedByRole);

internal sealed record OrderForemanBeforeAttemptResponse(
        int AttemptNumber,
        string Status,
        string SubmittedAt,
        string? DecidedAt,
        string? DecidedByRole,
        string? DecisionNote,
        List<OrderForemanWorkflowStepPhotoResponse> Photos);

internal sealed record OrderForemanBeforeDraftResponse(
        string Status,
        int? BaseAttemptNumber,
        int AttemptNumber,
        List<OrderForemanWorkflowStepPhotoResponse> Photos);

internal sealed record OrderForemanAfterAttemptResponse(
        int AttemptNumber,
        string Status,
        string SubmittedAt,
        string? DecidedAt,
        string? DecidedByRole,
        string? DecisionNote,
        List<OrderForemanWorkflowStepPhotoResponse> Photos);

internal sealed record OrderForemanAfterDraftResponse(
        string Status,
        int? BaseAttemptNumber,
        List<OrderForemanWorkflowStepPhotoResponse> Photos);

internal sealed record OrderForemanBeforeApprovalResponse(
        string State,
        string? SubmittedAt,
        string? ApprovedByRole,
        string? ApprovedAt);

internal sealed record ForemanWorkflowStatusInfo(
        string NextAction,
        string? WaitingOwner,
        string? WaitingReason,
        int? WaitingSlaMinutes);

internal sealed record OrderForemanWorkflowStepStatusesResponse(
        string Before,
        string During,
        string After);

internal sealed record OrderForemanWorkflowProgressResponse(
        long Version,
        string CurrentStep,
        List<OrderForemanWorkflowProgressStepResponse> Steps,
        List<string> AvailableActions);

internal sealed record OrderForemanWorkflowProgressStepResponse(
        string StepId,
        string Status,
        bool CanOpen,
        List<string> AvailableActions);

internal sealed record OrderForemanWorkflowMediaSummaryResponse(
        int Total,
        int Before,
        int During,
        int After,
        int IssueTowar,
        int IssueScope,
        List<OrderForemanWorkflowMediaItemResponse> Latest);

internal sealed record OrderForemanWorkflowMediaItemResponse(
        string MediaId,
        string Context,
        string? ObjectId,
        string? ShotKey,
        string? ClientMediaId,
        string? TagKind,
        string? TagValue,
        List<OrderForemanWorkflowPhotoTagResponse> AdditionalTags,
        string? StoredPath,
        string? PreviewUrl,
        string? ContentType,
        long? Size,
        string CompletedAt);

internal sealed record OrderForemanWorkflowStepPhotoResponse(
        string MediaId,
        string Context,
        string? ClientMediaId,
        string? TagKind,
        string? TagValue,
        List<OrderForemanWorkflowPhotoTagResponse> AdditionalTags,
        string? StoredPath,
        string? PreviewUrl,
        string? ContentType,
        long? Size,
        string CompletedAt);

internal sealed record OrderForemanWorkflowDuringObjectResponse(
        string ObjectId,
        string Name,
        string CreatedAt,
        bool IsClientWarehouse,
        bool IsMissingOnStore,
        string CompletionMode,
        string? CancellationReason,
        string? CancelledAt,
        string? CancelledByRole,
        string? Tag,
        string? StatusLabel,
        OrderForemanWorkflowDuringShotsResponse Shots,
        OrderForemanWorkflowWarehouseReceiptSeriesResponse? WarehouseReceiptSeries,
        List<OrderForemanWorkflowWarehouseReceiptSlotResponse>? WarehouseReceiptSlots,
        List<OrderForemanWorkflowDuringExtraPhotoResponse> ExtraPhotos,
        string? CreatedByRole);

internal sealed record OrderForemanWorkflowAdditionalNoteResponse(
        string NoteId,
        string Body,
        string CreatedAt,
        string AddedByRole,
        string? MutationId);

internal sealed record OrderForemanWorkflowDuringShotsResponse(
        OrderForemanWorkflowDuringShotResponse Front,
        OrderForemanWorkflowDuringShotResponse Left,
        OrderForemanWorkflowDuringShotResponse Right,
        OrderForemanWorkflowDuringShotResponse Back);

internal sealed record OrderForemanWorkflowDuringExtraPhotoResponse(
        string MediaId,
        string? ClientMediaId,
        string? PreviewUrl,
        string? StoredPath,
        string CompletedAt);

internal sealed record OrderForemanWorkflowWarehouseReceiptSeriesResponse(
        string Status,
        int CompletedSlots,
        int TotalSlots);

internal sealed record OrderForemanWorkflowWarehouseReceiptSlotResponse(
        string SlotKey,
        string? MediaId,
        string? PreviewUrl,
        string Status,
        string? CompletedAt);

internal sealed record OrderForemanWorkflowDuringShotResponse(
        string Status,
        string? MediaId,
        string? ClientMediaId,
        string? PreviewUrl,
        string? StoredPath,
        string? CompletedAt);

internal sealed record OrderForemanWorkflowDuringCompletionResponse(
        bool CanComplete,
        string? BlockingReason,
        string? BlockedObjectId,
        string? BlockedShotKey);

internal sealed record OrderForemanWorkflowCroGasResponse(
        bool Required,
        string Status,
        string? QuantityKg,
        bool IsBlockingDuringCompletion,
        string? BlockingReason,
        long Revision,
        string Authority,
        OrderForemanWorkflowCroGasPhotosResponse Photos);

internal sealed record OrderForemanWorkflowCroGasPhotosResponse(
        OrderForemanWorkflowCroGasPhotoResponse? Nameplate,
        OrderForemanWorkflowCroGasPhotoResponse? ScaleWithCylinder);

internal sealed record OrderForemanWorkflowCroGasPhotoResponse(
        string MediaId,
        string? ClientMediaId,
        string? PreviewUrl,
        string? StoredPath,
        string? ContentType,
        string CompletedAt);

internal sealed record OrderForemanWorkflowPhotoTagResponse(
        string Kind,
        string Value);

internal sealed record CompletedForemanMediaProjection(
        string MediaId,
        string Context,
        string? ObjectId,
        string? ShotKey,
        string? ClientMediaId,
        string? TagKind,
        string? TagValue,
        List<OrderForemanWorkflowPhotoTagResponse> AdditionalTags,
        string? StoredPath,
        string? PreviewUrl,
        string? ContentType,
        long? Size,
        DateTimeOffset CompletedAt);

internal sealed record DuringObjectAccumulator(
        string ObjectId,
        string Name,
        DateTimeOffset CreatedAt,
        bool IsClientWarehouse = false,
        string? Tag = null,
        string? StatusLabel = null);

internal sealed record DuringShotProjection(
        string ObjectId,
        string ShotKey,
        string? ClientPhotoId,
        string? MediaId,
        DateTimeOffset OccurredAt);

internal sealed class WarehouseReceiptSlotKeyComparer : IEqualityComparer<(Guid, string)>
{
    public bool Equals((Guid, string) x, (Guid, string) y)
        => x.Item1 == y.Item1 && string.Equals(x.Item2, y.Item2, StringComparison.OrdinalIgnoreCase);

    public int GetHashCode((Guid, string) obj)
        => HashCode.Combine(obj.Item1, StringComparer.OrdinalIgnoreCase.GetHashCode(obj.Item2));
}
