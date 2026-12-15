using System.Text.Json;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.ForemanWorkflow;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Application.UnitTests;

public sealed class ForemanMediaUseCasesTests
{
    [Fact]
    public async Task Init_media_appends_request_and_returns_new_media_id()
    {
        var commandStore = new FakeOrderForemanCommandStore();
        var historyStore = new FakeOrderForemanHistoryStore();
        var useCases = CreateUseCases(commandStore, historyStore);

        var result = await useCases.InitMedia(
            ForemanWorkflowTestData.OrderId,
            " client-1 ",
            "before",
            objectId: null,
            shotKey: null,
            " IMAGE/JPEG ",
            size: 123,
            sha256: " ABC ",
            mutationId: " mutation-1 ",
            ForemanWorkflowTestData.ForemanActor,
            CancellationToken.None);

        var success = Assert.IsType<OrdersUseCaseResult.Success>(result);
        var output = JsonSerializer.SerializeToElement(success.Output);
        Assert.StartsWith("media-", output.GetProperty("mediaId").GetString(), StringComparison.Ordinal);

        var append = Assert.Single(historyStore.Appends);
        Assert.Equal(ForemanHistoryEventKind.MediaInitRequested, append.EventKind);
        using var payload = JsonDocument.Parse(append.PayloadJson!);
        Assert.Equal("client-1", payload.RootElement.GetProperty("clientMediaId").GetString());
        Assert.Equal("before", payload.RootElement.GetProperty("context").GetString());
        Assert.Equal("image/jpeg", payload.RootElement.GetProperty("mime").GetString());
        Assert.Equal("abc", payload.RootElement.GetProperty("sha256").GetString());
        Assert.Equal("mutation-1", payload.RootElement.GetProperty("mutationId").GetString());
        Assert.Equal(1, commandStore.SaveChangesCalls);
    }

    [Fact]
    public async Task Init_media_duplicate_mutation_returns_existing_media_id_without_append()
    {
        var historyStore = new FakeOrderForemanHistoryStore();
        historyStore.PayloadByMutation[(ForemanWorkflowTestData.OrderId, ForemanHistoryEventKind.MediaInitRequested, "mutation-1")] =
            JsonSerializer.Serialize(new { mediaId = "media-existing" });
        var useCases = CreateUseCases(new FakeOrderForemanCommandStore(), historyStore);

        var result = await useCases.InitMedia(
            ForemanWorkflowTestData.OrderId,
            "client-1",
            "before",
            objectId: null,
            shotKey: null,
            "image/jpeg",
            size: 123,
            sha256: null,
            mutationId: "mutation-1",
            ForemanWorkflowTestData.ForemanActor,
            CancellationToken.None);

        var success = Assert.IsType<OrdersUseCaseResult.Success>(result);
        var output = JsonSerializer.SerializeToElement(success.Output);
        Assert.Equal("media-existing", output.GetProperty("mediaId").GetString());
        Assert.Empty(historyStore.Appends);
    }

    [Theory]
    [InlineData("text/html")]
    [InlineData("image/svg+xml")]
    [InlineData("application/xhtml+xml")]
    public async Task Init_media_rejects_active_content_mime_types(string mime)
    {
        var commandStore = new FakeOrderForemanCommandStore();
        var historyStore = new FakeOrderForemanHistoryStore();
        var useCases = CreateUseCases(commandStore, historyStore);

        var result = await useCases.InitMedia(
            ForemanWorkflowTestData.OrderId,
            "client-1",
            "before",
            objectId: null,
            shotKey: null,
            mime,
            size: 123,
            sha256: null,
            mutationId: null,
            ForemanWorkflowTestData.ForemanActor,
            CancellationToken.None);

        Assert.IsType<OrdersUseCaseResult.Validation>(result);
        Assert.Empty(historyStore.Appends);
        Assert.Equal(0, commandStore.SaveChangesCalls);
    }

    [Fact]
    public async Task Upload_media_content_saves_binary_and_appends_uploaded_event()
    {
        var historyStore = new FakeOrderForemanHistoryStore();
        historyStore.LatestPayloadByMediaId[(ForemanWorkflowTestData.OrderId, ForemanHistoryEventKind.MediaInitRequested, "media-1")] =
            InitPayload("media-1", "before", mime: "image/jpeg");
        var storage = new FakeOrderForemanMediaStorage();
        var useCases = CreateUseCases(new FakeOrderForemanCommandStore(), historyStore, mediaStorage: storage);

        var result = await useCases.UploadMediaContent(
            ForemanWorkflowTestData.OrderId,
            " media-1 ",
            " image/png ",
            new MemoryStream([1, 2, 3]),
            contentLength: 3,
            ForemanWorkflowTestData.ForemanActor,
            CancellationToken.None);

        Assert.IsType<OrdersUseCaseResult.Success>(result);
        var save = Assert.Single(storage.Saves);
        Assert.EndsWith("media-1.png", save.Path, StringComparison.Ordinal);
        Assert.Equal([1, 2, 3], save.Bytes);

        var append = Assert.Single(historyStore.Appends);
        Assert.Equal(ForemanHistoryEventKind.MediaContentUploaded, append.EventKind);
        using var payload = JsonDocument.Parse(append.PayloadJson!);
        Assert.Equal("media-1", payload.RootElement.GetProperty("mediaId").GetString());
        Assert.Equal("image/png", payload.RootElement.GetProperty("contentType").GetString());
        Assert.Equal(3, payload.RootElement.GetProperty("size").GetInt64());
    }

    [Fact]
    public async Task Upload_media_content_rejects_active_content_type_even_when_init_was_safe()
    {
        var historyStore = new FakeOrderForemanHistoryStore();
        historyStore.LatestPayloadByMediaId[(ForemanWorkflowTestData.OrderId, ForemanHistoryEventKind.MediaInitRequested, "media-1")] =
            InitPayload("media-1", "before", mime: "image/jpeg");
        var storage = new FakeOrderForemanMediaStorage();
        var useCases = CreateUseCases(new FakeOrderForemanCommandStore(), historyStore, mediaStorage: storage);

        var result = await useCases.UploadMediaContent(
            ForemanWorkflowTestData.OrderId,
            "media-1",
            "text/html",
            new MemoryStream([1, 2, 3]),
            contentLength: 3,
            ForemanWorkflowTestData.ForemanActor,
            CancellationToken.None);

        Assert.IsType<OrdersUseCaseResult.Validation>(result);
        Assert.Empty(storage.Saves);
        Assert.Empty(historyStore.Appends);
    }

    [Fact]
    public async Task Complete_media_appends_completed_event_and_updates_before_state()
    {
        var commandStore = new FakeOrderForemanCommandStore();
        var historyStore = new FakeOrderForemanHistoryStore();
        historyStore.LatestPayloadByMediaId[(ForemanWorkflowTestData.OrderId, ForemanHistoryEventKind.MediaInitRequested, "media-1")] =
            InitPayload("media-1", "before", clientMediaId: "client-1");
        historyStore.LatestPayloadByMediaId[(ForemanWorkflowTestData.OrderId, ForemanHistoryEventKind.MediaContentUploaded, "media-1")] =
            UploadedPayload("media-1");
        var useCases = CreateUseCases(commandStore, historyStore);

        var result = await useCases.CompleteMedia(
            ForemanWorkflowTestData.OrderId,
            " media-1 ",
            " mutation-1 ",
            " preset ",
            " Front ",
            [new ForemanPhotoTagDto("custom", "Door")],
            ForemanWorkflowTestData.ForemanActor,
            CancellationToken.None);

        Assert.IsType<OrdersUseCaseResult.Success>(result);
        var append = Assert.Single(historyStore.Appends);
        Assert.Equal(ForemanHistoryEventKind.MediaCompleted, append.EventKind);
        using var payload = JsonDocument.Parse(append.PayloadJson!);
        Assert.Equal("media-1", payload.RootElement.GetProperty("mediaId").GetString());
        Assert.Equal("preset", payload.RootElement.GetProperty("tagKind").GetString());
        Assert.Equal("Front", payload.RootElement.GetProperty("tagValue").GetString());
        Assert.Equal(ForemanWorkflowStepStatus.InProgress, commandStore.WorkflowState.BeforeStatus);
        Assert.Equal(1, commandStore.SaveChangesCalls);
    }

    [Fact]
    public async Task Complete_media_replacement_archives_previous_active_photo_atomically()
    {
        var commandStore = new FakeOrderForemanCommandStore();
        var historyStore = new FakeOrderForemanHistoryStore();
        historyStore.LatestPayloadByMediaId[(ForemanWorkflowTestData.OrderId, ForemanHistoryEventKind.MediaInitRequested, "media-new")] =
            InitPayload("media-new", "before", clientMediaId: "client-new");
        historyStore.LatestPayloadByMediaId[(ForemanWorkflowTestData.OrderId, ForemanHistoryEventKind.MediaContentUploaded, "media-new")] =
            UploadedPayload("media-new");
        var mediaReadPort = new FakeOrderForemanMediaReadPort();
        mediaReadPort.ActiveCompletedMedia.Add(Media("media-old", "before", "client-old"));
        var useCases = CreateUseCases(commandStore, historyStore, mediaReadPort: mediaReadPort);

        var result = await useCases.CompleteMediaReplacement(
            ForemanWorkflowTestData.OrderId,
            "media-new",
            "media-old",
            "mutation-1",
            tagKind: null,
            tagValue: null,
            additionalTags: [],
            ForemanWorkflowTestData.ForemanActor,
            CancellationToken.None);

        Assert.IsType<OrdersUseCaseResult.Success>(result);
        Assert.Equal(
            [ForemanHistoryEventKind.MediaCompleted, ForemanHistoryEventKind.MediaArchived, ForemanHistoryEventKind.MediaReplacementCompleted],
            historyStore.Appends.Select(x => x.EventKind).ToArray());
        using var archivePayload = JsonDocument.Parse(historyStore.Appends[1].PayloadJson!);
        Assert.Equal("media-old", archivePayload.RootElement.GetProperty("mediaId").GetString());
        Assert.Equal("media-new", archivePayload.RootElement.GetProperty("replacementMediaId").GetString());
        Assert.Equal("replaced", archivePayload.RootElement.GetProperty("reason").GetString());
        Assert.Equal(1, commandStore.SaveChangesCalls);
    }

    [Fact]
    public async Task Archive_media_appends_archive_event_for_active_photo()
    {
        var historyStore = new FakeOrderForemanHistoryStore();
        var mediaReadPort = new FakeOrderForemanMediaReadPort();
        mediaReadPort.ActiveCompletedMedia.Add(Media("media-1", "before", "client-1"));
        var useCases = CreateUseCases(new FakeOrderForemanCommandStore(), historyStore, mediaReadPort: mediaReadPort);

        var result = await useCases.ArchiveMedia(
            ForemanWorkflowTestData.OrderId,
            " media-1 ",
            " deleted ",
            replacementMediaId: null,
            mutationId: " mutation-1 ",
            ForemanWorkflowTestData.ForemanActor,
            CancellationToken.None);

        Assert.IsType<OrdersUseCaseResult.Success>(result);
        var append = Assert.Single(historyStore.Appends);
        Assert.Equal(ForemanHistoryEventKind.MediaArchived, append.EventKind);
        using var payload = JsonDocument.Parse(append.PayloadJson!);
        Assert.Equal("media-1", payload.RootElement.GetProperty("mediaId").GetString());
        Assert.Equal("deleted", payload.RootElement.GetProperty("reason").GetString());
    }

    [Fact]
    public async Task Update_media_tags_appends_tag_update_for_active_photo()
    {
        var historyStore = new FakeOrderForemanHistoryStore();
        var mediaReadPort = new FakeOrderForemanMediaReadPort();
        mediaReadPort.ActiveCompletedMedia.Add(Media("media-1", "after", "client-1"));
        var useCases = CreateUseCases(new FakeOrderForemanCommandStore(), historyStore, mediaReadPort: mediaReadPort);

        var result = await useCases.UpdateMediaTags(
            ForemanWorkflowTestData.OrderId,
            "media-1",
            "mutation-1",
            "custom",
            "Finished",
            [],
            ForemanWorkflowTestData.ForemanActor,
            CancellationToken.None);

        Assert.IsType<OrdersUseCaseResult.Success>(result);
        var append = Assert.Single(historyStore.Appends);
        Assert.Equal(ForemanHistoryEventKind.MediaTagsUpdated, append.EventKind);
        using var payload = JsonDocument.Parse(append.PayloadJson!);
        Assert.Equal("custom", payload.RootElement.GetProperty("tagKind").GetString());
        Assert.Equal("Finished", payload.RootElement.GetProperty("tagValue").GetString());
    }

    private static ForemanMediaUseCases CreateUseCases(
        FakeOrderForemanCommandStore commandStore,
        FakeOrderForemanHistoryStore historyStore,
        FakeOrderForemanMediaReadPort? mediaReadPort = null,
        FakeOrderForemanMediaStorage? mediaStorage = null)
    {
        var resolvedMediaReadPort = mediaReadPort ?? new FakeOrderForemanMediaReadPort();
        var resolvedMediaStorage = mediaStorage ?? new FakeOrderForemanMediaStorage();
        return new ForemanMediaUseCases(
            new ForemanMediaInitUseCase(commandStore, historyStore),
            new ForemanMediaContentUseCase(commandStore, historyStore, resolvedMediaStorage),
            new ForemanMediaCompletionUseCase(commandStore, historyStore, resolvedMediaReadPort),
            new ForemanMediaArchiveUseCase(commandStore, historyStore, resolvedMediaReadPort));
    }

    private static string InitPayload(
        string mediaId,
        string context,
        string? clientMediaId = null,
        string? mime = "image/jpeg")
        => JsonSerializer.Serialize(new
        {
            mediaId,
            clientMediaId,
            context,
            objectId = (string?)null,
            shotKey = (string?)null,
            mime,
            size = 123,
            sha256 = (string?)null,
        });

    private static string UploadedPayload(string mediaId)
        => JsonSerializer.Serialize(new
        {
            mediaId,
            contentType = "image/jpeg",
            size = 123,
            storedPath = $"orders/{ForemanWorkflowTestData.OrderId:D}/foreman-media/{mediaId}.jpg",
        });

    private static ForemanCompletedMediaSnapshot Media(string mediaId, string context, string clientMediaId)
        => new(
            mediaId,
            context,
            ObjectId: null,
            ShotKey: null,
            ClientMediaId: clientMediaId,
            TagKind: null,
            TagValue: null,
            AdditionalTags: [],
            StoredPath: $"orders/{ForemanWorkflowTestData.OrderId:D}/foreman-media/{mediaId}.jpg",
            ContentType: "image/jpeg",
            Size: 123,
            CompletedAt: DateTimeOffset.UtcNow);

    private sealed class FakeOrderForemanMediaStorage : IOrderForemanMediaStorage
    {
        public List<(string Path, byte[] Bytes)> Saves { get; } = [];
        public List<string> Deletes { get; } = [];

        public string BuildStoredPath(Guid orderId, string subdirectory, string fileName)
            => $"orders/{orderId:D}/{subdirectory.Replace('\\', '/')}/{fileName}";

        public string BuildMediaStoredPath(Guid orderId, string? context, string? objectId, string? shotKey, string fileName)
            => BuildStoredPath(orderId, $"foreman-media/{context ?? "unknown"}", fileName);

        public bool IsPathWithinRoot(string storedPath)
            => !storedPath.Contains("..", StringComparison.Ordinal);

        public async Task Save(string storedPath, Stream content, CancellationToken ct)
        {
            using var memory = new MemoryStream();
            await content.CopyToAsync(memory, ct);
            Saves.Add((storedPath, memory.ToArray()));
        }

        public Task TryDelete(string storedPath, CancellationToken ct)
        {
            Deletes.Add(storedPath);
            return Task.CompletedTask;
        }

        public Task<Stream?> OpenReadIfSafe(string storedPath, CancellationToken ct)
            => Task.FromResult<Stream?>(null);
    }
}
