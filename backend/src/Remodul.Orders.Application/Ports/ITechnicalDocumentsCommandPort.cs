using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;

namespace Remodul.Orders.Application.Ports;

public interface ITechnicalDocumentsCommandPort
{
    Task<OrdersUseCaseResult> UploadTechnicalPdf(Guid orderId, string technology, OrdersDocumentUpload upload, OrdersActorContext actor, CancellationToken ct);
    Task<OrdersUseCaseResult> UploadAggregatesLocationEvidence(Guid orderId, OrdersDocumentUpload upload, OrdersActorContext actor, CancellationToken ct);
    Task<OrdersUseCaseResult> DeleteAggregatesLocationEvidence(Guid orderId, OrdersActorContext actor, CancellationToken ct);
    Task<OrdersUseCaseResult> UploadAdditionalTechnicalAttachment(Guid orderId, OrdersDocumentUpload upload, OrdersActorContext actor, CancellationToken ct);
    Task<OrdersUseCaseResult> DeleteAdditionalTechnicalAttachment(Guid orderId, Guid attachmentId, OrdersActorContext actor, CancellationToken ct);
}
