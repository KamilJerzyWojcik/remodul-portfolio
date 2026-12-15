using Microsoft.Extensions.Logging;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.Documents;
using Remodul.Orders.Application.UseCases.OrdersCore;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class ModernizationProtocolRealtimeCommandPortDecorator(
    IModernizationProtocolCommandPort inner,
    IOrdersRealtimePublisher ordersRealtimePublisher,
    OrdersRealtimeNotificationFactory ordersRealtimeNotificationFactory,
    ILogger<ModernizationProtocolRealtimeCommandPortDecorator> logger)
    : IModernizationProtocolCommandPort
{
    public Task<OrdersUseCaseResult> GenerateModernizationProtocolPdf(Guid orderId, OrdersActorContext actor, CancellationToken ct)
        => ExecuteMutation(orderId, () => inner.GenerateModernizationProtocolPdf(orderId, actor, ct), ct);

    public Task<OrdersUseCaseResult> UploadSignedModernizationProtocol(Guid orderId, OrdersDocumentUpload upload, OrdersActorContext actor, CancellationToken ct)
        => ExecuteMutation(orderId, () => inner.UploadSignedModernizationProtocol(orderId, upload, actor, ct), ct);

    public Task<OrdersUseCaseResult> ApproveSignedModernizationProtocol(Guid orderId, OrdersActorContext actor, CancellationToken ct)
        => ExecuteMutation(orderId, () => inner.ApproveSignedModernizationProtocol(orderId, actor, ct), ct);

    public Task<OrdersUseCaseResult> RequestModernizationProtocolRevision(Guid orderId, string coordinatorComment, OrdersActorContext actor, CancellationToken ct)
        => ExecuteMutation(orderId, () => inner.RequestModernizationProtocolRevision(orderId, coordinatorComment, actor, ct), ct);

    public Task<OrdersUseCaseResult> DownloadGeneratedModernizationProtocolPdf(Guid orderId, OrdersActorContext actor, CancellationToken ct)
        => inner.DownloadGeneratedModernizationProtocolPdf(orderId, actor, ct);

    public Task<OrdersUseCaseResult> DownloadSignedModernizationProtocolPdf(Guid orderId, OrdersActorContext actor, CancellationToken ct)
        => inner.DownloadSignedModernizationProtocolPdf(orderId, actor, ct);

    public Task<OrdersUseCaseResult> DownloadSignedModernizationProtocolPackage(Guid orderId, OrdersActorContext actor, CancellationToken ct)
        => inner.DownloadSignedModernizationProtocolPackage(orderId, actor, ct);

    private async Task<OrdersUseCaseResult> ExecuteMutation(
        Guid orderId,
        Func<Task<OrdersUseCaseResult>> action,
        CancellationToken ct)
    {
        var result = await action();
        if (result is not OrdersUseCaseResult.Success)
            return result;

        try
        {
            var notification = await ordersRealtimeNotificationFactory.CreateModernizationProtocolChanged(orderId, ct);
            await ordersRealtimePublisher.PublishOrderChanged(notification, ct);
        }
        catch (Exception ex)
        {
            logger.LogWarning(ex, "Failed to publish realtime modernization protocol update for order {OrderId}.", orderId);
        }

        return result;
    }
}
