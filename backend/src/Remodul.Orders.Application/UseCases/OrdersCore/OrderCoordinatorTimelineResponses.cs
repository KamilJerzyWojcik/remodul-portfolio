using System.Text.Json.Nodes;

namespace Remodul.Orders.Application.UseCases.OrdersCore;

public sealed record OrderCoordinatorTimelineResponse(
    Guid OrderId,
    string OrderNumber,
    string BusinessStatus,
    string FormStage,
    string ActiveStepId,
    IReadOnlyList<OrderCoordinatorTimelineStepResponse> Steps,
    IReadOnlyList<OrderCoordinatorDecisionItemResponse> DecisionItems,
    OrderCoordinatorSpecialistSnapshotResponse SpecialistSnapshot,
    OrderCoordinatorSnapshotResponse CoordinatorSnapshot,
    OrderCoordinatorExecutionSnapshotResponse ExecutionSnapshot,
    OrderCoordinatorInvoiceSnapshotResponse InvoiceSnapshot);

public sealed record OrderCoordinatorTimelineStepResponse(
    string StepId,
    string Status,
    IReadOnlyList<string> Blockers);

public sealed record OrderCoordinatorDecisionItemResponse(
    Guid ItemId,
    string StepId,
    string EventType,
    string ActorRole,
    string OccurredAt,
    JsonObject? Payload);

public sealed record OrderCoordinatorSpecialistSnapshotResponse(
    bool DataComplete,
    string ActivityDescription,
    string KeysLocation,
    string OldTechnologyPdf,
    string NewTechnologyPdf,
    string WorkGuidelines,
    string CopperInstallationScope,
    string AggregatesLocation,
    string AggregatesLocationAttachmentStoredPath,
    string AggregatesLocationAttachmentFileName,
    string AggregatesLocationAttachmentContentType,
    string CrewWorkLimitations,
    string ItemsToTake,
    bool WarehouseTransportRequired,
    string ItemsToWarehouse,
    Guid? WarehousemanId,
    string WarehousemanName,
    IReadOnlyList<OrderWarehouseRequestedObject> WarehouseRequestedObjects,
    string AdditionalInformation);

public sealed record OrderCoordinatorSnapshotResponse(
    string CoordinatorStage2State,
    bool DataComplete,
    string EstimatedAmount,
    bool CroRequired,
    string? CroQuantityKg,
    string CrewMode,
    bool SubcontractorAssigned,
    Guid? SubcontractorId,
    string? SubcontractorName,
    Guid? ForemanWorkerId,
    string Foreman,
    IReadOnlyList<Guid> WorkerIds,
    string Workers,
    IReadOnlyList<OrderCoordinatorWarehouseObjectSnapshotResponse> WarehouseDeliveryObjects);

public sealed record OrderCoordinatorWarehouseObjectSnapshotResponse(
    Guid ObjectId,
    string Name,
    string Tag,
    string Status,
    bool TransportToWarehouse,
    int Sequence);

public sealed record OrderCoordinatorExecutionSnapshotResponse(
    string? ExecutionStartedAt,
    string? ExecutionDoneAt,
    string ForemanWorkflowStatus,
    bool WorkDocumentationReadyForSealing,
    OrderCoordinatorGeneratedWorkDocumentationPdfSnapshotResponse? GeneratedWorkDocumentationPdf,
    OrderWorkDocumentationApprovalSnapshotResponse? WorkDocumentationApproval,
    OrderCoordinatorSealedWorkDocumentationPdfSnapshotResponse? SealedWorkDocumentationPdf,
    OrderCoordinatorWarehousemanTaskSnapshotResponse? WarehousemanTask,
    OrderCoordinatorForemanWorkflowSnapshotResponse ForemanWorkflow,
    OrderCoordinatorModernizationProtocolSnapshotResponse ModernizationProtocol);

public sealed record OrderCoordinatorModernizationProtocolSnapshotResponse(
    string State,
    string? GeneratedFileName,
    string? GeneratedAtUtc,
    string? SignedFileName,
    string? SignedPackageKind,
    int SignedFilesCount,
    string? SignedSubmittedAtUtc,
    string? ApprovedAtUtc,
    string? LastUpdatedAtUtc,
    string? CoordinatorComment,
    string? RevisionRequestedAtUtc);

public sealed record OrderCoordinatorWarehousemanTaskSnapshotResponse(
    string Status,
    bool CanCancel,
    string? CompletedAt,
    string? CancelledAt,
    int CompletedObjects,
    int TotalObjects);

public sealed record OrderCoordinatorForemanWorkflowSnapshotResponse(
    OrderCoordinatorForemanEvidenceStepSnapshotResponse Before,
    OrderCoordinatorForemanDuringStepSnapshotResponse During,
    OrderCoordinatorForemanEvidenceStepSnapshotResponse After,
    IReadOnlyList<string> Blockers);

public sealed record OrderCoordinatorForemanEvidenceStepSnapshotResponse(
    string Status,
    int PhotosCount,
    string? SubmittedAt,
    string? DecidedAt,
    string? DecidedByRole,
    string? DecisionNote);

public sealed record OrderCoordinatorForemanDuringStepSnapshotResponse(
    string Status,
    int ObjectsCount,
    string CroStatus,
    string? CroQuantityKg,
    bool CroQuantityPresent,
    bool CroNameplatePhotoPresent,
    bool CroScaleWithCylinderPhotoPresent,
    string? CompletedAt);

public sealed record OrderCoordinatorGeneratedWorkDocumentationPdfSnapshotResponse(
    string FileName,
    string GeneratedAtUtc,
    bool IsDraft,
    bool IsStale,
    string Status);

public sealed record OrderWorkDocumentationApprovalSnapshotResponse(
    string State,
    string? ApprovedAtUtc,
    bool IsValid);

public sealed record OrderCoordinatorSealedWorkDocumentationPdfSnapshotResponse(
    string FileName,
    string SealedAtUtc,
    string Status);

public sealed record OrderCoordinatorInvoiceSnapshotResponse(
    bool InvoiceIssued,
    bool ModernizationProtocolApproved,
    bool CanIssueInvoice,
    bool PaymentCompleted);
