using Microsoft.Extensions.Logging;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Application.UseCases.WorkDocumentation;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class WorkDocumentationRealtimeCommandPortDecorator(
    IWorkDocumentationCommandPort inner,
    IOrdersRealtimePublisher ordersRealtimePublisher,
    OrdersRealtimeNotificationFactory ordersRealtimeNotificationFactory,
    ILogger<WorkDocumentationRealtimeCommandPortDecorator> logger)
    : IWorkDocumentationCommandPort
{
    public Task<OrdersUseCaseResult> GenerateWorkDocumentationPdf(Guid orderId, OrdersActorContext actor, CancellationToken ct)
        => ExecuteMutation(
            orderId,
            WorkDocumentationVocabulary.ToWire(WorkDocumentationRealtimeChangeKind.GeneratedPdf),
            () => inner.GenerateWorkDocumentationPdf(orderId, actor, ct),
            ct);

    public Task<OrdersUseCaseResult> ApproveWorkDocumentation(Guid orderId, OrdersActorContext actor, CancellationToken ct)
        => ExecuteMutation(
            orderId,
            WorkDocumentationVocabulary.ToWire(WorkDocumentationRealtimeChangeKind.CoordinatorApproval),
            () => inner.ApproveWorkDocumentation(orderId, actor, ct),
            ct);

    public Task<OrdersUseCaseResult> ConfirmCoordinatorCroGas(Guid orderId, string quantityKg, OrdersDocumentUpload upload, OrdersActorContext actor, CancellationToken ct)
        => ExecuteMutation(
            orderId,
            WorkDocumentationVocabulary.ToWire(WorkDocumentationRealtimeChangeKind.CoordinatorApproval),
            () => inner.ConfirmCoordinatorCroGas(orderId, quantityKg, upload, actor, ct),
            ct);

    private async Task<OrdersUseCaseResult> ExecuteMutation(
        Guid orderId,
        string changeKind,
        Func<Task<OrdersUseCaseResult>> action,
        CancellationToken ct)
    {
        var result = await action();
        if (result is not OrdersUseCaseResult.Success)
            return result;

        try
        {
            var notification = await ordersRealtimeNotificationFactory.CreateWorkDocumentationChanged(orderId, changeKind, ct);
            await ordersRealtimePublisher.PublishOrderChanged(notification, ct);
        }
        catch (Exception ex)
        {
            logger.LogWarning(ex, "Failed to publish realtime {ChangeKind} update for order {OrderId}.", changeKind, orderId);
        }

        return result;
    }
}
