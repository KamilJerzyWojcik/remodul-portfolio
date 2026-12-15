using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class EfWorkDocumentationCommandPort(
    OrdersGenerateWorkDocumentationPdfCommandHandlerEf generateWorkDocumentationPdfCommandHandler,
    OrdersApproveWorkDocumentationCommandHandlerEf approveWorkDocumentationCommandHandler,
    OrdersConfirmCoordinatorCroGasCommandHandlerEf confirmCoordinatorCroGasCommandHandler)
    : IWorkDocumentationCommandPort
{
    public Task<OrdersUseCaseResult> GenerateWorkDocumentationPdf(Guid orderId, OrdersActorContext actor, CancellationToken ct)
        => generateWorkDocumentationPdfCommandHandler.GenerateWorkDocumentationPdf(orderId, actor, ct);

    public Task<OrdersUseCaseResult> ApproveWorkDocumentation(Guid orderId, OrdersActorContext actor, CancellationToken ct)
        => approveWorkDocumentationCommandHandler.Approve(orderId, actor, ct);

    public Task<OrdersUseCaseResult> ConfirmCoordinatorCroGas(Guid orderId, string quantityKg, OrdersDocumentUpload upload, OrdersActorContext actor, CancellationToken ct)
        => confirmCoordinatorCroGasCommandHandler.Confirm(orderId, quantityKg, upload, actor, ct);
}
