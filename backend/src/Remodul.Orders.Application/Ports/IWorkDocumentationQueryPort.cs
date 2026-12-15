using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;

namespace Remodul.Orders.Application.Ports;

public interface IWorkDocumentationQueryPort
{
    Task<OrdersUseCaseResult> GetGeneratedWorkDocumentationPdf(Guid orderId, OrdersActorContext actor, CancellationToken ct);
    Task<OrdersUseCaseResult> DownloadGeneratedWorkDocumentationPdf(Guid orderId, OrdersActorContext actor, CancellationToken ct);
    Task<OrdersUseCaseResult> DownloadSealedWorkDocumentationPdf(Guid orderId, OrdersActorContext actor, CancellationToken ct);
    Task<OrdersUseCaseResult> DownloadCoordinatorCroGasPhoto(Guid orderId, string slotKey, OrdersActorContext actor, CancellationToken ct);
    Task<OrdersUseCaseResult> GetWorkDocumentationApproval(Guid orderId, OrdersActorContext actor, CancellationToken ct);
}
