namespace Remodul.Orders.Application.Ports;

public interface IOrderDocumentPresenceReader
{
    Task<bool> HasWorkDocumentation(Guid orderId, CancellationToken ct);
}
