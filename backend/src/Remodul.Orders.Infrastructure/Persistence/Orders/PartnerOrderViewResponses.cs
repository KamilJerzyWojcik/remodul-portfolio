namespace Remodul.Orders.Infrastructure.Persistence;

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
    PartnerModernizationProtocolResponse ModernizationProtocol,
    List<PartnerBeforePhotoResponse> BeforePhotos,
    List<PartnerAfterPhotoResponse> AfterPhotos,
    List<PartnerBeforeAttemptResponse> BeforeAttempts,
    List<PartnerAfterAttemptResponse> AfterAttempts,
    List<string> AvailableActions);

// Slice 6 — partner-facing projection of the modernization protocol state
// machine. State values mirror the coordinator timeline snapshot so the
// PWA can render PartnerModernizationProtocolSection without translating
// vocabulary.
public sealed record PartnerModernizationProtocolResponse(
    string State,
    bool CanUploadSigned,
    bool CanDownloadGenerated,
    string? GeneratedAtUtc,
    string? SignedFileName,
    string? SignedPackageKind,
    int SignedFilesCount,
    string? SignedSubmittedAtUtc,
    string? ApprovedAtUtc,
    string? LastUpdatedAtUtc,
    string? CoordinatorComment,
    string? RevisionRequestedAtUtc);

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
    string CompletedAt,
    string? PrimaryTag,
    List<PartnerPhotoTagResponse> AdditionalTags);

public sealed record PartnerPhotoTagResponse(
    string Kind,
    string Value);

public sealed record PartnerBeforeAttemptResponse(
    int AttemptNumber,
    string Status,
    string SubmittedAt,
    string? DecidedAt,
    string? DecidedByRole,
    string? DecisionNote,
    List<PartnerBeforePhotoResponse> Photos);

public sealed record PartnerAfterPhotoResponse(
    string MediaId,
    string? PreviewUrl,
    string CompletedAt);

public sealed record PartnerAfterAttemptResponse(
    int AttemptNumber,
    string Status,
    string SubmittedAt,
    string? DecidedAt,
    string? DecidedByRole,
    string? DecisionNote,
    List<PartnerAfterPhotoResponse> Photos);
