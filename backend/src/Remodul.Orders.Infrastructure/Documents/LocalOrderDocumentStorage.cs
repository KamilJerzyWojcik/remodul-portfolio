using Remodul.Orders.Application.Ports;

namespace Remodul.Orders.Infrastructure.Documents;

public sealed class LocalOrderDocumentStorage(string rootPath) : IOrderDocumentStorage
{
    private readonly string _rootPath = Path.GetFullPath(rootPath);

    public string BuildStoredPath(Guid orderId, string? subdirectory, string fileName)
    {
        var safeFileName = Path.GetFileName(fileName);
        if (string.IsNullOrWhiteSpace(safeFileName))
            safeFileName = "document.bin";

        var orderRoot = Path.Combine(_rootPath, orderId.ToString());
        if (!string.IsNullOrWhiteSpace(subdirectory))
            orderRoot = Path.Combine(orderRoot, subdirectory.Trim());

        return Path.Combine(orderRoot, safeFileName);
    }

    public async Task Save(string storedPath, Stream content, CancellationToken ct)
    {
        if (!IsPathWithinRoot(storedPath))
            throw new InvalidOperationException("Document path is outside the storage root.");

        var directory = Path.GetDirectoryName(storedPath);
        if (!string.IsNullOrWhiteSpace(directory))
            Directory.CreateDirectory(directory);

        await using var target = File.Create(storedPath);
        await content.CopyToAsync(target, ct);
        await target.FlushAsync(ct);
    }

    public Task<Stream?> OpenRead(string storedPath, CancellationToken ct)
    {
        ct.ThrowIfCancellationRequested();
        if (!IsPathWithinRoot(storedPath))
            return Task.FromResult<Stream?>(null);

        if (!File.Exists(storedPath))
            return Task.FromResult<Stream?>(null);

        Stream stream = File.OpenRead(storedPath);
        return Task.FromResult<Stream?>(stream);
    }

    public Task<bool> Exists(string storedPath, CancellationToken ct)
    {
        ct.ThrowIfCancellationRequested();
        if (!IsPathWithinRoot(storedPath))
            return Task.FromResult(false);

        return Task.FromResult(File.Exists(storedPath));
    }

    public Task<bool> TryDelete(string storedPath, CancellationToken ct)
    {
        ct.ThrowIfCancellationRequested();
        if (!IsPathWithinRoot(storedPath))
            return Task.FromResult(false);

        try
        {
            if (File.Exists(storedPath))
                File.Delete(storedPath);

            return Task.FromResult(true);
        }
        catch
        {
            return Task.FromResult(false);
        }
    }

    public bool IsPathWithinRoot(string storedPath)
    {
        var fullPath = Path.GetFullPath(storedPath);
        var fullRoot = _rootPath.TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar)
            + Path.DirectorySeparatorChar;

        var comparison = OperatingSystem.IsWindows()
            ? StringComparison.OrdinalIgnoreCase
            : StringComparison.Ordinal;

        return fullPath.StartsWith(fullRoot, comparison);
    }
}
