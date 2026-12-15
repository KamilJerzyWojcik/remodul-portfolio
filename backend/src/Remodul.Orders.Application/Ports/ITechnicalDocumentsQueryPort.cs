using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;

namespace Remodul.Orders.Application.Ports;

public interface ITechnicalDocumentsQueryPort
{
    Task<OrdersUseCaseResult> GetOrderDocuments(Guid orderId, OrdersActorContext actor, CancellationToken ct);
    Task<OrdersUseCaseResult> DownloadTechnicalPdf(Guid orderId, string technology, OrdersActorContext actor, CancellationToken ct);
    Task<OrdersUseCaseResult> DownloadAggregatesLocationEvidence(Guid orderId, OrdersActorContext actor, CancellationToken ct);
    Task<OrdersUseCaseResult> DownloadAdditionalTechnicalAttachment(Guid orderId, Guid attachmentId, OrdersActorContext actor, CancellationToken ct);
}
