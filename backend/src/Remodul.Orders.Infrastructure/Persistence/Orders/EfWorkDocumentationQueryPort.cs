using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class EfWorkDocumentationQueryPort(
    OrdersGetGeneratedWorkDocumentationPdfQueryHandlerEf getGeneratedWorkDocumentationPdfQueryHandler,
    OrdersDownloadGeneratedWorkDocumentationPdfQueryHandlerEf downloadGeneratedWorkDocumentationPdfQueryHandler,
    OrdersDownloadSealedWorkDocumentationPdfQueryHandlerEf downloadSealedWorkDocumentationPdfQueryHandler,
    OrdersDownloadCoordinatorCroGasPhotoQueryHandlerEf downloadCoordinatorCroGasPhotoQueryHandler,
    OrdersGetWorkDocumentationApprovalQueryHandlerEf getWorkDocumentationApprovalQueryHandler)
    : IWorkDocumentationQueryPort
{
    public Task<OrdersUseCaseResult> GetGeneratedWorkDocumentationPdf(Guid orderId, OrdersActorContext actor, CancellationToken ct)
        => getGeneratedWorkDocumentationPdfQueryHandler.GetGeneratedWorkDocumentationPdf(orderId, actor, ct);

    public Task<OrdersUseCaseResult> DownloadGeneratedWorkDocumentationPdf(Guid orderId, OrdersActorContext actor, CancellationToken ct)
        => downloadGeneratedWorkDocumentationPdfQueryHandler.DownloadGeneratedWorkDocumentationPdf(orderId, actor, ct);

    public Task<OrdersUseCaseResult> DownloadSealedWorkDocumentationPdf(Guid orderId, OrdersActorContext actor, CancellationToken ct)
        => downloadSealedWorkDocumentationPdfQueryHandler.DownloadSealedWorkDocumentationPdf(orderId, actor, ct);

    public Task<OrdersUseCaseResult> DownloadCoordinatorCroGasPhoto(Guid orderId, string slotKey, OrdersActorContext actor, CancellationToken ct)
        => downloadCoordinatorCroGasPhotoQueryHandler.DownloadCoordinatorCroGasPhoto(orderId, slotKey, actor, ct);

    public Task<OrdersUseCaseResult> GetWorkDocumentationApproval(Guid orderId, OrdersActorContext actor, CancellationToken ct)
        => getWorkDocumentationApprovalQueryHandler.GetApproval(orderId, actor, ct);
}
