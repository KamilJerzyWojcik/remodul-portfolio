using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.Documents;
using Remodul.Orders.Application.UseCases.OrdersCore;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class EfModernizationProtocolCommandPort(
    OrdersGenerateModernizationProtocolPdfCommandHandlerEf generateHandler,
    OrdersUploadSignedModernizationProtocolCommandHandlerEf uploadHandler,
    OrdersApproveSignedModernizationProtocolCommandHandlerEf approveHandler,
    OrdersRequestModernizationProtocolRevisionCommandHandlerEf revisionHandler,
    OrdersDownloadModernizationProtocolPdfQueryHandlerEf downloadHandler)
    : IModernizationProtocolCommandPort
{
    public Task<OrdersUseCaseResult> GenerateModernizationProtocolPdf(Guid orderId, OrdersActorContext actor, CancellationToken ct)
        => generateHandler.GenerateModernizationProtocolPdf(orderId, actor, ct);

    public Task<OrdersUseCaseResult> UploadSignedModernizationProtocol(Guid orderId, OrdersDocumentUpload upload, OrdersActorContext actor, CancellationToken ct)
        => uploadHandler.UploadSignedModernizationProtocol(orderId, upload, actor, ct);

    public Task<OrdersUseCaseResult> ApproveSignedModernizationProtocol(Guid orderId, OrdersActorContext actor, CancellationToken ct)
        => approveHandler.ApproveSignedModernizationProtocol(orderId, actor, ct);

    public Task<OrdersUseCaseResult> RequestModernizationProtocolRevision(Guid orderId, string coordinatorComment, OrdersActorContext actor, CancellationToken ct)
        => revisionHandler.RequestRevision(orderId, coordinatorComment, actor, ct);

    public Task<OrdersUseCaseResult> DownloadGeneratedModernizationProtocolPdf(Guid orderId, OrdersActorContext actor, CancellationToken ct)
        => downloadHandler.DownloadGenerated(orderId, actor, ct);

    public Task<OrdersUseCaseResult> DownloadSignedModernizationProtocolPdf(Guid orderId, OrdersActorContext actor, CancellationToken ct)
        => downloadHandler.DownloadSigned(orderId, actor, ct);

    public Task<OrdersUseCaseResult> DownloadSignedModernizationProtocolPackage(Guid orderId, OrdersActorContext actor, CancellationToken ct)
        => downloadHandler.DownloadSignedPackage(orderId, actor, ct);
}
