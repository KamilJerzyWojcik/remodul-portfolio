using System.Text.Json.Nodes;

namespace Remodul.Orders.Api.Contracts.OrdersV2;

public sealed record CreateOrderV2Request(
    string OrderType,
    Guid ExecutorCompanyId,
    Guid PartnerId,
    string Location,
    string SapNumber,
    string ExecutionDate,
    bool? ExceptionMode = null,
    string? ExceptionJustification = null);

public sealed record DecideOrderV2ExceptionRequest(string Decision, string? Reason);

public sealed record AssignOrderV2SubcontractorRequest(Guid SubcontractorId);

public sealed record CompleteOrderV2CrewRequest(Guid ForemanWorkerId, List<Guid>? WorkerIds);

public sealed record ReplaceOrderV2WarehouseDeliveryObjectItemRequest(
    Guid? ObjectId,
    string Name,
    int? Quantity = null,
    bool? TransportToWarehouse = null);

public sealed record ReportForemanTowarIssueRequest(
    int PhotosCount,
    string? Note,
    string? MutationId = null);

public sealed record ReportForemanScopeIssueRequest(
    string ScopeType,
    int PhotosCount,
    string? Note,
    string? MutationId = null);

public sealed record DecideForemanScopeIssueRequest(
    string Decision,
    string? Note,
    string? MutationId = null);

public sealed record DecideForemanAfterPartnerRequest(
    string Decision,
    string? Note,
    string? MutationId = null);

public sealed record DecideForemanBeforePartnerRequest(
    string Decision,
    string? Note,
    string? MutationId = null);

public sealed record InitForemanMediaRequest(
    string ClientMediaId,
    string Context,
    string? ObjectId,
    string? ShotKey,
    string Mime,
    long Size,
    string? Sha256,
    string? MutationId = null);

public sealed record CompleteForemanMediaRequest(
    string? MutationId = null,
    string? TagKind = null,
    string? TagValue = null,
    List<ForemanPhotoTagRequest>? AdditionalTags = null);

public sealed record CompleteForemanMediaReplacementRequest(
    string ReplacementMediaId,
    string? MutationId = null,
    string? TagKind = null,
    string? TagValue = null,
    List<ForemanPhotoTagRequest>? AdditionalTags = null);

public sealed record UpdateForemanMediaTagsRequest(
    string? MutationId = null,
    string? TagKind = null,
    string? TagValue = null,
    List<ForemanPhotoTagRequest>? AdditionalTags = null);

public sealed record ArchiveForemanMediaRequest(
    string Reason,
    string? ReplacementMediaId = null,
    string? MutationId = null);

public sealed record ForemanPhotoTagRequest(
    string Kind,
    string Value);

public sealed record UpsertForemanDuringObjectRequest(
    string ObjectId,
    string Name,
    string? MutationId = null,
    bool IsClientWarehouse = false,
    bool IsMissingOnStore = false);

public sealed record CancelForemanDuringObjectRequest(
    string Reason,
    string? MutationId = null);

public sealed record RestoreForemanDuringObjectRequest(
    string? MutationId = null);

public sealed record DeleteForemanDuringObjectRequest(
    string? MutationId = null);

public sealed record UpsertForemanDuringShotRequest(
    string? ClientPhotoId,
    string? MediaId,
    string? MutationId = null);

public sealed record SubmitForemanBeforeWorkflowRequest(
    List<string>? ActiveClientMediaIds = null,
    string? MutationId = null);

public sealed record StartForemanBeforeWorkflowRequest(
    string? MutationId = null);

public sealed record SubmitForemanAfterWorkflowRequest(
    List<string>? ActiveClientMediaIds = null,
    string? MutationId = null);

public sealed record FinalizeForemanAfterWorkflowRequest(
    string? MutationId = null);

public sealed record CompleteForemanDuringWorkflowRequest(
    List<ForemanDuringObjectSnapshotRequest>? Objects = null,
    ForemanCroGasSnapshotRequest? CroGas = null,
    string? MutationId = null);

public sealed record SaveForemanDuringCroGasRequest(
    string Mode,
    string? QuantityKg = null,
    ForemanCroGasPhotoSnapshotRequest? Nameplate = null,
    ForemanCroGasPhotoSnapshotRequest? ScaleWithCylinder = null,
    string? MutationId = null);

public sealed record ClearForemanDuringCroGasRequest(
    string? MutationId = null);

public sealed record AddForemanAdditionalNoteRequest(
    string Body,
    string MutationId);

public sealed record ForemanCroGasSnapshotRequest(
    string Mode,
    string? QuantityKg,
    ForemanCroGasPhotoSnapshotRequest? Nameplate = null,
    ForemanCroGasPhotoSnapshotRequest? ScaleWithCylinder = null);

public sealed record ForemanCroGasPhotoSnapshotRequest(
    string? ClientPhotoId,
    string? MediaId);

public sealed record ForemanDuringObjectSnapshotRequest(
    string ObjectId,
    ForemanDuringShotSnapshotRequest Front,
    ForemanDuringShotSnapshotRequest Left,
    ForemanDuringShotSnapshotRequest Right,
    ForemanDuringShotSnapshotRequest Back,
    List<ForemanDuringExtraPhotoSnapshotRequest>? ExtraPhotos = null,
    bool IsMissingOnStore = false,
    string CompletionMode = "photos",
    string? CancellationReason = null);

public sealed record ForemanDuringShotSnapshotRequest(
    string? ClientPhotoId,
    string? MediaId);

public sealed record ForemanDuringExtraPhotoSnapshotRequest(
    string? ClientPhotoId,
    string? MediaId);

public sealed record MobileSyncBatchRequest(
    List<MobileSyncBatchMutationRequest> Mutations);

public sealed record MobileSyncBatchMutationRequest(
    string MutationId,
    Guid OrderId,
    string Type,
    string? DeviceId = null,
    string? CreatedAt = null,
    JsonObject? Payload = null,
    long? BaseVersion = null);

public sealed record PartnerOrderViewResponse(
    Guid OrderId,
    string OrderNumber,
    string ExecutionDate,
    string Location,
    string BusinessStatus,
    string? ForemanWorkflowStatus,
    PartnerForemanContactResponse? ForemanContact,
    PartnerBeforeConfirmationResponse BeforePartnerConfirmation,
    PartnerAfterConfirmationResponse AfterPartnerConfirmation,
    PartnerWorkDocumentationResponse WorkDocumentation,
    List<PartnerBeforePhotoResponse> BeforePhotos,
    List<PartnerAfterPhotoResponse> AfterPhotos,
    List<PartnerBeforeAttemptResponse> BeforeAttempts,
    List<PartnerAfterAttemptResponse> AfterAttempts,
    List<string> AvailableActions);

public sealed record PartnerForemanContactResponse(
    string FullName,
    string Phone,
    string ContactPrompt);

public sealed record PartnerBeforeConfirmationResponse(
    string Status,
    string? SentAt,
    string? ConfirmedAt,
    string? ApprovedByRole,
    string? Note);

public sealed record PartnerAfterConfirmationResponse(
    string Status,
    string? SentAt,
    string? ConfirmedAt,
    string? ApprovedByRole,
    string? Note);

public sealed record PartnerWorkDocumentationResponse(
    bool IsAvailable,
    string? FileName,
    string? DownloadUrl,
    string? Fingerprint,
    string Status,
    string? GeneratedAt,
    string ApprovalStatus);

public sealed record PartnerBeforePhotoResponse(
    string MediaId,
    string? PreviewUrl,
    string CompletedAt);

public sealed record PartnerAfterPhotoResponse(
    string MediaId,
    string? PreviewUrl,
    string CompletedAt);

public sealed record WarehousemanObjectDetailResponse(
    Guid OrderId,
    Guid ObjectId,
    string Name,
    string Tag,
    string Status,
    WarehousemanTaskSummaryResponse WarehousemanTask,
    List<WarehousemanObjectPhotoResponse> ForemanDemolitionPhotos,
    WarehousemanObjectForemanReceiptGateResponse ForemanReceiptGate,
    WarehousemanObjectReceiptSeriesResponse WarehouseReceiptSeries,
    List<WarehousemanObjectReceiptSlotResponse> WarehouseReceiptSlots);

public sealed record WarehousemanTaskSummaryResponse(
    string Status,
    bool CanComplete,
    string? CompletedAt,
    int CompletedObjects,
    int TotalObjects);

public sealed record WarehousemanObjectPhotoResponse(
    string MediaId,
    string? PreviewUrl,
    string? ShotKey,
    string CompletedAt);

public sealed record WarehousemanObjectReceiptSeriesResponse(
    string Status,
    int CompletedSlots,
    int TotalSlots);

public sealed record WarehousemanObjectForemanReceiptGateResponse(
    string Status,
    int RequiredShotsCompleted,
    int RequiredShotsTotal,
    List<string> MissingShotKeys);

public sealed record WarehousemanObjectReceiptSlotResponse(
    string SlotKey,
    string? MediaId,
    string? PreviewUrl,
    string Status,
    string? CompletedAt);

public sealed record PartnerBeforeAttemptResponse(
    int AttemptNumber,
    string Status,
    string SubmittedAt,
    string? DecidedAt,
    string? DecidedByRole,
    string? DecisionNote,
    List<PartnerBeforePhotoResponse> Photos);

public sealed record PartnerAfterAttemptResponse(
    int AttemptNumber,
    string Status,
    string SubmittedAt,
    string? DecidedAt,
    string? DecidedByRole,
    string? DecisionNote,
    List<PartnerAfterPhotoResponse> Photos);
