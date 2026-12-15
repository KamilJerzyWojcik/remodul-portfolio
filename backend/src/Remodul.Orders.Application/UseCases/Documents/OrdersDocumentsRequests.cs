using MediatR;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;

namespace Remodul.Orders.Application.UseCases.Documents;

public sealed record GenerateWorkDocumentationPdfCommand(Guid OrderId, OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;
public sealed class GenerateWorkDocumentationPdfCommandHandler(IWorkDocumentationCommandPort repository) : IRequestHandler<GenerateWorkDocumentationPdfCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(GenerateWorkDocumentationPdfCommand request, CancellationToken cancellationToken)
        => repository.GenerateWorkDocumentationPdf(request.OrderId, request.Actor, cancellationToken);
}

public sealed record ApproveWorkDocumentationCommand(Guid OrderId, OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;
public sealed class ApproveWorkDocumentationCommandHandler(IWorkDocumentationCommandPort repository) : IRequestHandler<ApproveWorkDocumentationCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(ApproveWorkDocumentationCommand request, CancellationToken cancellationToken)
        => repository.ApproveWorkDocumentation(request.OrderId, request.Actor, cancellationToken);
}

public sealed record ConfirmCoordinatorCroGasCommand(
    Guid OrderId,
    string QuantityKg,
    OrdersDocumentUpload Upload,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;
public sealed class ConfirmCoordinatorCroGasCommandHandler(IWorkDocumentationCommandPort repository) : IRequestHandler<ConfirmCoordinatorCroGasCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(ConfirmCoordinatorCroGasCommand request, CancellationToken cancellationToken)
        => repository.ConfirmCoordinatorCroGas(request.OrderId, request.QuantityKg, request.Upload, request.Actor, cancellationToken);
}

public sealed record GetOrderDocumentsQuery(Guid OrderId, OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;
public sealed class GetOrderDocumentsQueryHandler(ITechnicalDocumentsQueryPort repository) : IRequestHandler<GetOrderDocumentsQuery, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(GetOrderDocumentsQuery request, CancellationToken cancellationToken)
        => repository.GetOrderDocuments(request.OrderId, request.Actor, cancellationToken);
}

public sealed record GetGeneratedWorkDocumentationPdfQuery(Guid OrderId, OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;
public sealed class GetGeneratedWorkDocumentationPdfQueryHandler(IWorkDocumentationQueryPort repository) : IRequestHandler<GetGeneratedWorkDocumentationPdfQuery, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(GetGeneratedWorkDocumentationPdfQuery request, CancellationToken cancellationToken)
        => repository.GetGeneratedWorkDocumentationPdf(request.OrderId, request.Actor, cancellationToken);
}

public sealed record DownloadGeneratedWorkDocumentationPdfQuery(Guid OrderId, OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;
public sealed class DownloadGeneratedWorkDocumentationPdfQueryHandler(IWorkDocumentationQueryPort repository) : IRequestHandler<DownloadGeneratedWorkDocumentationPdfQuery, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(DownloadGeneratedWorkDocumentationPdfQuery request, CancellationToken cancellationToken)
        => repository.DownloadGeneratedWorkDocumentationPdf(request.OrderId, request.Actor, cancellationToken);
}

public sealed record DownloadSealedWorkDocumentationPdfQuery(Guid OrderId, OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;
public sealed class DownloadSealedWorkDocumentationPdfQueryHandler(IWorkDocumentationQueryPort repository) : IRequestHandler<DownloadSealedWorkDocumentationPdfQuery, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(DownloadSealedWorkDocumentationPdfQuery request, CancellationToken cancellationToken)
        => repository.DownloadSealedWorkDocumentationPdf(request.OrderId, request.Actor, cancellationToken);
}

public sealed record DownloadCoordinatorCroGasPhotoQuery(Guid OrderId, string SlotKey, OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;
public sealed class DownloadCoordinatorCroGasPhotoQueryHandler(IWorkDocumentationQueryPort repository) : IRequestHandler<DownloadCoordinatorCroGasPhotoQuery, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(DownloadCoordinatorCroGasPhotoQuery request, CancellationToken cancellationToken)
        => repository.DownloadCoordinatorCroGasPhoto(request.OrderId, request.SlotKey, request.Actor, cancellationToken);
}

public sealed record GetWorkDocumentationApprovalQuery(Guid OrderId, OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;
public sealed class GetWorkDocumentationApprovalQueryHandler(IWorkDocumentationQueryPort repository) : IRequestHandler<GetWorkDocumentationApprovalQuery, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(GetWorkDocumentationApprovalQuery request, CancellationToken cancellationToken)
        => repository.GetWorkDocumentationApproval(request.OrderId, request.Actor, cancellationToken);
}

public sealed record UploadTechnicalPdfCommand(Guid OrderId, string Technology, OrdersDocumentUpload Upload, OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;
public sealed class UploadTechnicalPdfCommandHandler(ITechnicalDocumentsCommandPort repository) : IRequestHandler<UploadTechnicalPdfCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(UploadTechnicalPdfCommand request, CancellationToken cancellationToken)
        => repository.UploadTechnicalPdf(request.OrderId, request.Technology.Trim(), request.Upload, request.Actor, cancellationToken);
}

public sealed record DownloadTechnicalPdfQuery(Guid OrderId, string Technology, OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;
public sealed class DownloadTechnicalPdfQueryHandler(ITechnicalDocumentsQueryPort repository) : IRequestHandler<DownloadTechnicalPdfQuery, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(DownloadTechnicalPdfQuery request, CancellationToken cancellationToken)
        => repository.DownloadTechnicalPdf(request.OrderId, request.Technology.Trim(), request.Actor, cancellationToken);
}

public sealed record UploadAggregatesLocationEvidenceCommand(Guid OrderId, OrdersDocumentUpload Upload, OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;
public sealed class UploadAggregatesLocationEvidenceCommandHandler(ITechnicalDocumentsCommandPort repository)
    : IRequestHandler<UploadAggregatesLocationEvidenceCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(UploadAggregatesLocationEvidenceCommand request, CancellationToken cancellationToken)
        => repository.UploadAggregatesLocationEvidence(request.OrderId, request.Upload, request.Actor, cancellationToken);
}

public sealed record DownloadAggregatesLocationEvidenceQuery(Guid OrderId, OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;
public sealed class DownloadAggregatesLocationEvidenceQueryHandler(ITechnicalDocumentsQueryPort repository)
    : IRequestHandler<DownloadAggregatesLocationEvidenceQuery, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(DownloadAggregatesLocationEvidenceQuery request, CancellationToken cancellationToken)
        => repository.DownloadAggregatesLocationEvidence(request.OrderId, request.Actor, cancellationToken);
}

public sealed record DeleteAggregatesLocationEvidenceCommand(Guid OrderId, OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;
public sealed class DeleteAggregatesLocationEvidenceCommandHandler(ITechnicalDocumentsCommandPort repository)
    : IRequestHandler<DeleteAggregatesLocationEvidenceCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(DeleteAggregatesLocationEvidenceCommand request, CancellationToken cancellationToken)
        => repository.DeleteAggregatesLocationEvidence(request.OrderId, request.Actor, cancellationToken);
}

public sealed record UploadAdditionalTechnicalAttachmentCommand(Guid OrderId, OrdersDocumentUpload Upload, OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;
public sealed class UploadAdditionalTechnicalAttachmentCommandHandler(ITechnicalDocumentsCommandPort repository)
    : IRequestHandler<UploadAdditionalTechnicalAttachmentCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(UploadAdditionalTechnicalAttachmentCommand request, CancellationToken cancellationToken)
        => repository.UploadAdditionalTechnicalAttachment(request.OrderId, request.Upload, request.Actor, cancellationToken);
}

public sealed record DownloadAdditionalTechnicalAttachmentQuery(Guid OrderId, Guid AttachmentId, OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;
public sealed class DownloadAdditionalTechnicalAttachmentQueryHandler(ITechnicalDocumentsQueryPort repository)
    : IRequestHandler<DownloadAdditionalTechnicalAttachmentQuery, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(DownloadAdditionalTechnicalAttachmentQuery request, CancellationToken cancellationToken)
        => repository.DownloadAdditionalTechnicalAttachment(request.OrderId, request.AttachmentId, request.Actor, cancellationToken);
}

public sealed record DeleteAdditionalTechnicalAttachmentCommand(Guid OrderId, Guid AttachmentId, OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;
public sealed class DeleteAdditionalTechnicalAttachmentCommandHandler(ITechnicalDocumentsCommandPort repository)
    : IRequestHandler<DeleteAdditionalTechnicalAttachmentCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(DeleteAdditionalTechnicalAttachmentCommand request, CancellationToken cancellationToken)
        => repository.DeleteAdditionalTechnicalAttachment(request.OrderId, request.AttachmentId, request.Actor, cancellationToken);
}

public sealed record GeneratedWorkDocumentationPdfResponse(
    string FileName,
    string GeneratedAtUtc,
    Guid? GeneratedByUserId,
    string SourceFingerprint,
    bool IsDraft,
    bool IsStale,
    string Status);

public sealed record WorkDocumentationApprovalResponse(
    string State,
    string? ApprovedAtUtc,
    Guid? ApprovedByUserId,
    string? ApprovedSourceFingerprint,
    bool IsValid);

public sealed record SealedWorkDocumentationPdfResponse(
    string FileName,
    string SealedAtUtc,
    Guid? SealedByUserId,
    string SourceFingerprint,
    string Status);

public sealed record OrderDocumentsResponse(
    Guid OrderId,
    string OrderNumber,
    string Location,
    string ExecutionDate,
    IReadOnlyList<OrderDocumentItemResponse> Items);

public sealed record OrderDocumentItemResponse(
    string DocumentKey,
    string Category,
    string Title,
    string? FileName,
    string Status,
    string? CreatedAt,
    string SourceRole,
    string DownloadKind,
    string? Technology = null,
    Guid? SubmissionId = null,
    Guid? AttachmentId = null);
