using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class EfTechnicalDocumentsQueryPort(
    OrdersGetOrderDocumentsQueryHandlerEf getOrderDocumentsQueryHandler,
    OrdersDownloadTechnicalPdfQueryHandlerEf downloadTechnicalPdfQueryHandler,
    OrdersAggregatesLocationEvidenceHandlerEf aggregatesLocationEvidenceHandler,
    OrdersAdditionalTechnicalAttachmentsHandlerEf additionalTechnicalAttachmentsHandler)
    : ITechnicalDocumentsQueryPort
{
    public Task<OrdersUseCaseResult> GetOrderDocuments(Guid orderId, OrdersActorContext actor, CancellationToken ct)
        => getOrderDocumentsQueryHandler.GetOrderDocuments(orderId, actor, ct);

    public Task<OrdersUseCaseResult> DownloadTechnicalPdf(Guid orderId, string technology, OrdersActorContext actor, CancellationToken ct)
        => downloadTechnicalPdfQueryHandler.DownloadTechnicalPdf(orderId, technology, actor, ct);

    public Task<OrdersUseCaseResult> DownloadAggregatesLocationEvidence(Guid orderId, OrdersActorContext actor, CancellationToken ct)
        => aggregatesLocationEvidenceHandler.Download(orderId, actor, ct);

    public Task<OrdersUseCaseResult> DownloadAdditionalTechnicalAttachment(Guid orderId, Guid attachmentId, OrdersActorContext actor, CancellationToken ct)
        => additionalTechnicalAttachmentsHandler.Download(orderId, attachmentId, actor, ct);
}
