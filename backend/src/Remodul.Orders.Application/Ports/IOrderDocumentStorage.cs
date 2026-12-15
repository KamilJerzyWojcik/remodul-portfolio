namespace Remodul.Orders.Application.Ports;

public interface IOrderDocumentStorage
{
    string BuildStoredPath(Guid orderId, string? subdirectory, string fileName);
    Task Save(string storedPath, Stream content, CancellationToken ct);
    Task<Stream?> OpenRead(string storedPath, CancellationToken ct);
    Task<bool> Exists(string storedPath, CancellationToken ct);
    Task<bool> TryDelete(string storedPath, CancellationToken ct);
    bool IsPathWithinRoot(string storedPath);
}
