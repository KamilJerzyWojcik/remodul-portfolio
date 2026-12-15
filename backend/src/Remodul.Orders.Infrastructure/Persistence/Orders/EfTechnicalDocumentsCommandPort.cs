using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class EfTechnicalDocumentsCommandPort(
    OrdersUploadTechnicalPdfCommandHandlerEf uploadTechnicalPdfCommandHandler,
    OrdersAggregatesLocationEvidenceHandlerEf aggregatesLocationEvidenceHandler,
    OrdersAdditionalTechnicalAttachmentsHandlerEf additionalTechnicalAttachmentsHandler)
    : ITechnicalDocumentsCommandPort
{
    public Task<OrdersUseCaseResult> UploadTechnicalPdf(Guid orderId, string technology, OrdersDocumentUpload upload, OrdersActorContext actor, CancellationToken ct)
        => uploadTechnicalPdfCommandHandler.UploadTechnicalPdf(orderId, technology, upload, actor, ct);

    public Task<OrdersUseCaseResult> UploadAggregatesLocationEvidence(Guid orderId, OrdersDocumentUpload upload, OrdersActorContext actor, CancellationToken ct)
        => aggregatesLocationEvidenceHandler.Upload(orderId, upload, actor, ct);

    public Task<OrdersUseCaseResult> DeleteAggregatesLocationEvidence(Guid orderId, OrdersActorContext actor, CancellationToken ct)
        => aggregatesLocationEvidenceHandler.Delete(orderId, actor, ct);

    public Task<OrdersUseCaseResult> UploadAdditionalTechnicalAttachment(Guid orderId, OrdersDocumentUpload upload, OrdersActorContext actor, CancellationToken ct)
        => additionalTechnicalAttachmentsHandler.Upload(orderId, upload, actor, ct);

    public Task<OrdersUseCaseResult> DeleteAdditionalTechnicalAttachment(Guid orderId, Guid attachmentId, OrdersActorContext actor, CancellationToken ct)
        => additionalTechnicalAttachmentsHandler.Delete(orderId, attachmentId, actor, ct);
}
