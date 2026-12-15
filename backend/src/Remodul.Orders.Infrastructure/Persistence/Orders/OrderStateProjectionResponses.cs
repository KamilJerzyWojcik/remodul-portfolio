using System.Text.Json.Serialization;
using Remodul.Iam.Application.Ports;
using Remodul.Orders.Application.UseCases.OrdersCore;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed record OrderStateResponse(
    Guid OrderId,
    string OrderNumber,
    string ExecutionDate,
    string Location,
    string ClientCompanyName,
    string ContractorCompanyName,
    string FormStage,
    string BusinessStatus,
    string ForemanWorkflowStatus,
    bool ExceptionMode,
    bool AwaitingExceptionDecision,
    bool SubcontractorAssigned,
    string? CrewStatus,
    string? CoordinatorContact,
    OrderPartnerContactResponse? PartnerContact,
    OrderSpecialistAccountResponse? CreatedBySpecialist,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    WarehousemanTaskSummaryResponse? WarehousemanTask,
    OrderStageDataResponse StageData);

public sealed record OrderSpecialistAccountResponse(
    Guid AccountId,
    string DisplayName,
    string Login);

internal static class OrderSpecialistAccountProjection
{
    public static OrderSpecialistAccountResponse? Build(IamOrdersAccountModel? account)
    {
        if (account is null)
            return null;

        return new OrderSpecialistAccountResponse(
            account.AccountId,
            string.IsNullOrWhiteSpace(account.CompanyName) ? account.Login : account.CompanyName,
            account.Login);
    }
}

public sealed record OrderPartnerContactResponse(
    string? FullName,
    string? Phone,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    string? Email);

public sealed record OrderStageDataResponse(
    OrderInitializationStageDataResponse Initialization,
    OrderDataCollectionStageDataResponse DataCollection,
    OrderExecutionStageDataResponse Execution,
    OrderInvoiceStageDataResponse Invoice);

public sealed record OrderInitializationStageDataResponse(
    string Location,
    string SapNumber,
    Guid? PartnerId,
    Guid? SpecialistAccountId);

public sealed record OrderDataCollectionStageDataResponse(
    OrderTechnicalStageDataResponse SpecialistTechnical,
    List<OrderWarehouseDeliveryObjectResponse> WarehouseDeliveryObjects,
    OrderCoordinatorDataCollectionStageDataResponse CoordinatorCrew,
    OrderCoordinatorStage2ProgressResponse CoordinatorStage2);

public sealed record OrderWarehouseDeliveryObjectResponse(
    Guid ObjectId,
    string Name,
    string Tag,
    string Status,
    bool TransportToWarehouse,
    int Sequence,
    string ReceiptSeriesStatus);

public sealed record WarehousemanTaskSummaryResponse(
    string Status,
    bool CanComplete,
    string? CompletedAt,
    int CompletedObjects,
    int TotalObjects);

public sealed record OrderTechnicalStageDataResponse(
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
    List<OrderWarehouseRequestedObject> WarehouseRequestedObjects,
    List<OrderTechnicalAdditionalAttachmentResponse> AdditionalTechnicalAttachments,
    string AdditionalInformation,
    bool Complete);

public sealed record OrderTechnicalAdditionalAttachmentResponse(
    Guid AttachmentId,
    string FileName,
    string ContentType,
    long SizeBytes,
    string UploadedAtUtc);

public sealed record OrderCoordinatorDataCollectionStageDataResponse(
    Guid? SubcontractorId,
    bool Delegated,
    string EstimatedAmount,
    bool CollectGasForCro,
    string Foreman,
    string Workers,
    Guid? ForemanWorkerId,
    List<Guid> WorkerIds,
    string? CrewStatus,
    bool Complete);

public sealed record OrderCoordinatorStage2ProgressResponse(
    string State,
    bool WarehouseObjectsRequired,
    bool WarehouseObjectsSatisfied,
    bool CoordinatorInputsSatisfied,
    bool SubcontractorCrewSatisfied,
    bool Complete);

public sealed record OrderExecutionStageDataResponse(
    string DemolitionAmount,
    string WorkDocumentationPdf,
    string WorkDocumentationFileName,
    string WorkDocumentationStoredPath,
    OrderGeneratedWorkDocumentationPdfResponse? GeneratedWorkDocumentationPdf,
    OrderWorkDocumentationApprovalResponse? WorkDocumentationApproval,
    OrderSealedWorkDocumentationPdfResponse? SealedWorkDocumentationPdf,
    string? ExecutionStartedAt,
    string? ExecutionDoneAt);

public sealed record OrderInvoiceStageDataResponse(
    string InvoiceIssued,
    string WorkDocumentationPdf,
    string WorkDocumentationFileName,
    string WorkDocumentationStoredPath,
    OrderGeneratedWorkDocumentationPdfResponse? GeneratedWorkDocumentationPdf,
    OrderWorkDocumentationApprovalResponse? WorkDocumentationApproval,
    OrderSealedWorkDocumentationPdfResponse? SealedWorkDocumentationPdf);

public sealed record OrderGeneratedWorkDocumentationPdfResponse(
    string FileName,
    string GeneratedAtUtc,
    Guid? GeneratedByUserId,
    string SourceFingerprint,
    bool IsDraft,
    bool IsStale,
    string Status);

public sealed record OrderWorkDocumentationApprovalResponse(
    string State,
    string? ApprovedAtUtc,
    Guid? ApprovedByUserId,
    string? ApprovedSourceFingerprint,
    bool IsValid);

public sealed record OrderSealedWorkDocumentationPdfResponse(
    string FileName,
    string SealedAtUtc,
    Guid? SealedByUserId,
    string SourceFingerprint,
    string Status);
