using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;

namespace Remodul.Orders.Application.Ports;

public interface IWorkDocumentationCommandPort
{
    Task<OrdersUseCaseResult> GenerateWorkDocumentationPdf(Guid orderId, OrdersActorContext actor, CancellationToken ct);
    Task<OrdersUseCaseResult> ApproveWorkDocumentation(Guid orderId, OrdersActorContext actor, CancellationToken ct);
    Task<OrdersUseCaseResult> ConfirmCoordinatorCroGas(Guid orderId, string quantityKg, OrdersDocumentUpload upload, OrdersActorContext actor, CancellationToken ct);
}
