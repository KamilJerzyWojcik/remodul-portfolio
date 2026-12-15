namespace Remodul.Orders.Application.Ports;

public interface IOrderForemanMediaStorage
{
    string BuildStoredPath(Guid orderId, string subdirectory, string fileName);

    string BuildMediaStoredPath(Guid orderId, string? context, string? objectId, string? shotKey, string fileName);

    bool IsPathWithinRoot(string storedPath);

    Task Save(string storedPath, Stream content, CancellationToken ct);

    Task TryDelete(string storedPath, CancellationToken ct);

    Task<Stream?> OpenReadIfSafe(string storedPath, CancellationToken ct);
}
