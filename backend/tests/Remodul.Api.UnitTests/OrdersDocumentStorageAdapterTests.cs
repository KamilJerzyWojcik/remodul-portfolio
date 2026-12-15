using Remodul.Orders.Infrastructure.Documents;

namespace Remodul.Api.UnitTests;

public sealed class OrdersDocumentStorageAdapterTests
{
    [Fact]
    public void Build_stored_path_preserves_existing_orders_v2_storage_layout()
    {
        var root = Path.Combine(Path.GetTempPath(), $"orders-storage-{Guid.NewGuid():N}");
        var storage = new LocalOrderDocumentStorage(root);
        var orderId = Guid.NewGuid();

        var rootLevelPath = storage.BuildStoredPath(orderId, subdirectory: null, "work-documentation.pdf");
        var signedPath = storage.BuildStoredPath(orderId, "signed-work-documentation", "signed-work-documentation-1.pdf");

        Assert.Equal(Path.Combine(root, orderId.ToString(), "work-documentation.pdf"), rootLevelPath);
        Assert.Equal(Path.Combine(root, orderId.ToString(), "signed-work-documentation", "signed-work-documentation-1.pdf"), signedPath);
    }

    [Fact]
    public async Task Save_exists_openread_and_delete_roundtrip_is_supported()
    {
        var root = Path.Combine(Path.GetTempPath(), $"orders-storage-{Guid.NewGuid():N}");
        var storage = new LocalOrderDocumentStorage(root);
        var orderId = Guid.NewGuid();
        var storedPath = storage.BuildStoredPath(orderId, subdirectory: null, "work-documentation.pdf");

        await using var payload = new MemoryStream("%PDF-1.4\n%%EOF"u8.ToArray());
        await storage.Save(storedPath, payload, CancellationToken.None);

        Assert.True(await storage.Exists(storedPath, CancellationToken.None));
        Assert.True(storage.IsPathWithinRoot(storedPath));

        await using (var stream = await storage.OpenRead(storedPath, CancellationToken.None))
        {
            Assert.NotNull(stream);
            using var reader = new StreamReader(stream!);
            var content = await reader.ReadToEndAsync();
            Assert.Contains("%PDF-1.4", content);
        }

        var deleted = await storage.TryDelete(storedPath, CancellationToken.None);
        Assert.True(deleted);
        Assert.False(await storage.Exists(storedPath, CancellationToken.None));
    }

    [Fact]
    public void Path_guard_rejects_file_outside_root()
    {
        var root = Path.Combine(Path.GetTempPath(), $"orders-storage-{Guid.NewGuid():N}");
        var outside = Path.Combine(Path.GetTempPath(), $"orders-outside-{Guid.NewGuid():N}.pdf");
        var storage = new LocalOrderDocumentStorage(root);

        Assert.False(storage.IsPathWithinRoot(outside));
    }
}
