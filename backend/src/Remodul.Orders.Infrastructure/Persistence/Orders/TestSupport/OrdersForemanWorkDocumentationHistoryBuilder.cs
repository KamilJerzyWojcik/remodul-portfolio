using System.Text.Json;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.Workflow;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence.TestSupport;

internal static class OrdersForemanWorkDocumentationHistoryBuilder
{
    private static readonly byte[] SamplePreviewImageBytes =
        Convert.FromBase64String("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO8B9pQAAAAASUVORK5CYII=");

    public static async Task<OrderV2HistoryEntryEntity> BuildCompletedMediaEntry(
        IOrderForemanMediaStorage mediaStorage,
        Guid orderId,
        DateTimeOffset occurredAt,
        string mediaId,
        ForemanMediaContext context,
        string clientMediaId,
        string? objectId,
        ForemanShotKey? shotKey,
        string tagValue,
        string workerRole,
        CancellationToken cancellationToken)
    {
        var storedPath = mediaStorage.BuildStoredPath(orderId, "foreman-media", $"{mediaId}.png");
        await using var content = new MemoryStream(SamplePreviewImageBytes, writable: false);
        await mediaStorage.Save(storedPath, content, cancellationToken);

        return BuildHistoryEntry(
            orderId,
            occurredAt,
            ForemanHistoryEventKind.MediaCompleted,
            workerRole,
            new
            {
                mediaId,
                context = ForemanWorkflowVocabularyWireMapper.ToWire(context),
                objectId,
                shotKey = shotKey.HasValue ? ForemanWorkflowVocabularyWireMapper.ToWire(shotKey.Value) : null,
                clientMediaId,
                tagKind = ForemanWorkflowVocabularyWireMapper.ToWire(ForemanPhotoTagKind.Preset),
                tagValue,
                additionalTags = Array.Empty<string>(),
                storedPath,
                contentType = "image/png",
                size = SamplePreviewImageBytes.Length,
                mutationId = $"seed-{mediaId}",
            });
    }

    public static OrderV2HistoryEntryEntity BuildHistoryEntry(
        Guid orderId,
        DateTimeOffset occurredAt,
        ForemanHistoryEventKind eventKind,
        string actorRole,
        object payload)
        => new()
        {
            Id = Guid.NewGuid(),
            OrderId = orderId,
            OccurredAt = occurredAt,
            EventType = ForemanHistoryEventKindPersistenceMapper.ToWire(eventKind),
            ActorRole = actorRole,
            ActorAccountId = null,
            PayloadJson = JsonSerializer.Serialize(payload),
        };

    public static IReadOnlyList<(ForemanShotKey ShotKey, int MinuteOffset)> RequiredDuringShots()
        =>
        [
            (ForemanShotKey.Front, 7),
            (ForemanShotKey.Left, 8),
            (ForemanShotKey.Right, 9),
            (ForemanShotKey.Back, 10),
        ];

    public static object ShotPhoto(
        IReadOnlyDictionary<ForemanShotKey, string> mediaByShot,
        ForemanShotKey shotKey)
    {
        var mediaId = mediaByShot[shotKey];
        return new { clientPhotoId = mediaId, mediaId };
    }
}
