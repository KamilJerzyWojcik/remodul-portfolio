namespace Remodul.Orders.Application.Ports;

public interface IOrderForemanNotificationPort
{
    /// <summary>Builds the workflow-changed notification (incl. audience) without persisting or signalling.
    /// The caller appends it through <see cref="IOrdersUnitOfWork"/> so the event commits atomically with
    /// the foreman mutation.</summary>
    Task<OrdersRealtimeNotification> BuildWorkflowChanged(Guid orderId, CancellationToken ct);
}
