using Remodul.Orders.Application.Ports;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class OrderForemanMediaStorageAdapter(
    IOrderDocumentStorage documentStorage)
    : IOrderForemanMediaStorage
{
    public string BuildStoredPath(Guid orderId, string subdirectory, string fileName)
        => documentStorage.BuildStoredPath(orderId, subdirectory, fileName);

    public string BuildMediaStoredPath(Guid orderId, string? context, string? objectId, string? shotKey, string fileName)
        => documentStorage.BuildStoredPath(
            orderId,
            OrdersV2FileStorageRules.ResolveForemanMediaStorageSubdirectory(context, objectId, shotKey),
            fileName);

    public bool IsPathWithinRoot(string storedPath)
        => documentStorage.IsPathWithinRoot(storedPath);

    public Task Save(string storedPath, Stream content, CancellationToken ct)
        => documentStorage.Save(storedPath, content, ct);

    public Task TryDelete(string storedPath, CancellationToken ct)
        => documentStorage.TryDelete(storedPath, ct);

    public Task<Stream?> OpenReadIfSafe(string storedPath, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(storedPath) || !documentStorage.IsPathWithinRoot(storedPath))
            return Task.FromResult<Stream?>(null);

        return documentStorage.OpenRead(storedPath, ct);
    }
}
