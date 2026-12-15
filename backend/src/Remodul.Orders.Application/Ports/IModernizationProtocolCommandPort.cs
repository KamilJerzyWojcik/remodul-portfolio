using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.Documents;
using Remodul.Orders.Application.UseCases.OrdersCore;

namespace Remodul.Orders.Application.Ports;

public interface IModernizationProtocolCommandPort
{
    Task<OrdersUseCaseResult> GenerateModernizationProtocolPdf(Guid orderId, OrdersActorContext actor, CancellationToken ct);

    Task<OrdersUseCaseResult> UploadSignedModernizationProtocol(Guid orderId, OrdersDocumentUpload upload, OrdersActorContext actor, CancellationToken ct);

    Task<OrdersUseCaseResult> ApproveSignedModernizationProtocol(Guid orderId, OrdersActorContext actor, CancellationToken ct);

    Task<OrdersUseCaseResult> RequestModernizationProtocolRevision(Guid orderId, string coordinatorComment, OrdersActorContext actor, CancellationToken ct);

    Task<OrdersUseCaseResult> DownloadGeneratedModernizationProtocolPdf(Guid orderId, OrdersActorContext actor, CancellationToken ct);

    Task<OrdersUseCaseResult> DownloadSignedModernizationProtocolPdf(Guid orderId, OrdersActorContext actor, CancellationToken ct);

    Task<OrdersUseCaseResult> DownloadSignedModernizationProtocolPackage(Guid orderId, OrdersActorContext actor, CancellationToken ct);
}
