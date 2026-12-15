using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.ForemanWorkflow;
using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Application.UnitTests;

public sealed class ForemanMediaPreviewUseCaseTests
{
    private static readonly Guid OrderId = Guid.Parse("aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa");

    [Fact]
    public async Task Download_returns_null_for_archived_media_without_opening_storage()
    {
        var history = new FakeHistoryStore { Archived = true };
        var storage = new FakeMediaStorage();
        var useCase = new ForemanMediaPreviewUseCase(history, storage);

        var result = await useCase.Download(OrderId, " media-1 ", CancellationToken.None);

        Assert.Null(result);
        Assert.Null(storage.RequestedStoredPath);
    }

    [Fact]
    public async Task Download_returns_file_stream_for_completed_media()
    {
        await using var content = new MemoryStream([1, 2, 3]);
        var history = new FakeHistoryStore
        {
            CompletedPayload = """
                {"storedPath":"orders/aaaaaaaa/photo.jpg","contentType":"image/jpeg"}
                """,
        };
        var storage = new FakeMediaStorage { StreamToReturn = content };
        var useCase = new ForemanMediaPreviewUseCase(history, storage);

        var result = await useCase.Download(OrderId, "media-1", CancellationToken.None);

        Assert.NotNull(result);
        Assert.Same(content, result.Content);
        Assert.Equal("image/jpeg", result.ContentType);
        Assert.Equal("orders/aaaaaaaa/photo.jpg", storage.RequestedStoredPath);
    }

    [Fact]
    public async Task Download_defaults_content_type_when_payload_has_no_content_type()
    {
        await using var content = new MemoryStream([1]);
        var history = new FakeHistoryStore
        {
            CompletedPayload = """
                {"storedPath":"orders/aaaaaaaa/photo.jpg"}
                """,
        };
        var storage = new FakeMediaStorage { StreamToReturn = content };
        var useCase = new ForemanMediaPreviewUseCase(history, storage);

        var result = await useCase.Download(OrderId, "media-1", CancellationToken.None);

        Assert.NotNull(result);
        Assert.Equal("application/octet-stream", result.ContentType);
    }

    [Theory]
    [InlineData("text/html")]
    [InlineData("image/svg+xml")]
    [InlineData("application/xhtml+xml")]
    public async Task Download_does_not_return_active_content_types_inline(string contentType)
    {
        await using var content = new MemoryStream([1]);
        var history = new FakeHistoryStore
        {
            CompletedPayload = $$"""
                {"storedPath":"orders/aaaaaaaa/photo.bin","contentType":"{{contentType}}"}
                """,
        };
        var storage = new FakeMediaStorage { StreamToReturn = content };
        var useCase = new ForemanMediaPreviewUseCase(history, storage);

        var result = await useCase.Download(OrderId, "media-1", CancellationToken.None);

        Assert.NotNull(result);
        Assert.Equal("application/octet-stream", result.ContentType);
    }

    [Fact]
    public async Task Download_returns_null_when_storage_rejects_or_cannot_open_path()
    {
        var history = new FakeHistoryStore
        {
            CompletedPayload = """
                {"storedPath":"orders/aaaaaaaa/photo.jpg","contentType":"image/jpeg"}
                """,
        };
        var storage = new FakeMediaStorage();
        var useCase = new ForemanMediaPreviewUseCase(history, storage);

        var result = await useCase.Download(OrderId, "media-1", CancellationToken.None);

        Assert.Null(result);
    }

    private sealed class FakeMediaStorage : IOrderForemanMediaStorage
    {
        public Stream? StreamToReturn { get; init; }
        public string? RequestedStoredPath { get; private set; }

        public string BuildStoredPath(Guid orderId, string subdirectory, string fileName)
            => $"{orderId:N}/{subdirectory}/{fileName}";

        public string BuildMediaStoredPath(Guid orderId, string? context, string? objectId, string? shotKey, string fileName)
            => BuildStoredPath(orderId, context ?? "foreman-media", fileName);

        public bool IsPathWithinRoot(string storedPath)
            => true;

        public Task Save(string storedPath, Stream content, CancellationToken ct)
            => Task.CompletedTask;

        public Task TryDelete(string storedPath, CancellationToken ct)
            => Task.CompletedTask;

        public Task<Stream?> OpenReadIfSafe(string storedPath, CancellationToken ct)
        {
            RequestedStoredPath = storedPath;
            return Task.FromResult(StreamToReturn);
        }
    }

    private sealed class FakeHistoryStore : IOrderForemanHistoryStore
    {
        public bool Archived { get; init; }
        public string? CompletedPayload { get; init; }

        public Guid Append(ForemanHistoryAppend entry)
            => throw new NotSupportedException();

        public Task<bool> Exists(Guid orderId, ForemanHistoryEventKind eventKind, CancellationToken ct)
            => throw new NotSupportedException();

        public Task<int> Count(Guid orderId, ForemanHistoryEventKind eventKind, CancellationToken ct)
            => throw new NotSupportedException();

        public Task<bool> ExistsByMutation(Guid orderId, ForemanHistoryEventKind eventKind, string mutationId, CancellationToken ct)
            => throw new NotSupportedException();

        public Task<bool> ExistsByMediaId(Guid orderId, ForemanHistoryEventKind eventKind, string mediaId, CancellationToken ct)
            => Task.FromResult(eventKind == ForemanHistoryEventKind.MediaArchived && Archived);

        public Task<bool> ExistsByRequestId(Guid orderId, ForemanHistoryEventKind eventKind, string requestId, CancellationToken ct)
            => throw new NotSupportedException();

        public Task<string?> FindPayloadByMutation(Guid orderId, ForemanHistoryEventKind eventKind, string mutationId, CancellationToken ct)
            => throw new NotSupportedException();

        public Task<string?> FindLatestPayload(Guid orderId, ForemanHistoryEventKind eventKind, CancellationToken ct)
            => throw new NotSupportedException();

        public Task<string?> FindLatestPayloadByMediaId(Guid orderId, ForemanHistoryEventKind eventKind, string mediaId, CancellationToken ct)
            => Task.FromResult(eventKind == ForemanHistoryEventKind.MediaCompleted ? CompletedPayload : null);

        public Task<IReadOnlyList<ForemanHistoryPayloadEntry>> FindPayloads(Guid orderId, ForemanHistoryEventKind eventKind, CancellationToken ct)
            => throw new NotSupportedException();

        public Task<IReadOnlyList<ForemanHistoryEventPayloadEntry>> FindEventPayloads(Guid orderId, IReadOnlyCollection<ForemanHistoryEventKind> eventKinds, CancellationToken ct)
            => throw new NotSupportedException();

        public Task<IReadOnlyList<ForemanHistoryOrderEventPayloadEntry>> FindEventPayloads(IReadOnlyCollection<Guid> orderIds, ForemanHistoryEventKind eventKind, CancellationToken ct)
            => throw new NotSupportedException();

        public Task<ForemanHistoryEventPayloadEntry?> FindLatestEventPayload(Guid orderId, IReadOnlyCollection<ForemanHistoryEventKind> eventKinds, CancellationToken ct)
            => throw new NotSupportedException();

        public Task<IReadOnlyDictionary<Guid, int>> CountByOrderIds(IReadOnlyCollection<Guid> orderIds, ForemanHistoryEventKind eventKind, CancellationToken ct)
            => throw new NotSupportedException();

        public Task<IReadOnlyList<ForemanHistoryPayloadEntry>> FindPayloadsByObjectId(Guid orderId, ForemanHistoryEventKind eventKind, string objectId, CancellationToken ct)
            => throw new NotSupportedException();
    }
}
