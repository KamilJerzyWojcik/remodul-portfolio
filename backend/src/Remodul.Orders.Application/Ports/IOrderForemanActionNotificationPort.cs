namespace Remodul.Orders.Application.Ports;

public interface IOrderForemanActionNotificationPort
{
    Task NotifyPartnerBeforeReviewPending(Guid orderId, Guid historyEntryId, CancellationToken ct);

    Task NotifyPartnerAfterReviewPending(Guid orderId, Guid historyEntryId, CancellationToken ct);

    Task NotifyForemanBeforeDecision(Guid orderId, Guid historyEntryId, string decision, CancellationToken ct);

    Task NotifyForemanAfterDecision(Guid orderId, Guid historyEntryId, string decision, CancellationToken ct);

    Task NotifyWarehousemanReceiptReady(Guid orderId, Guid historyEntryId, CancellationToken ct);

    Task NotifyPartnerProtocolToSign(Guid orderId, Guid historyEntryId, CancellationToken ct);
}
