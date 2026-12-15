using System.Text.Json;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Application.UseCases.ForemanWorkflow;

public sealed class ForemanMediaPreviewUseCase(
    IOrderForemanHistoryStore historyStore,
    IOrderForemanMediaStorage mediaStorage)
{
    public async Task<ForemanMediaPreviewDownload?> Download(
        Guid orderId,
        string mediaId,
        CancellationToken ct)
    {
        var normalizedMediaId = mediaId.Trim();
        var archived = await historyStore.ExistsByMediaId(
            orderId,
            ForemanHistoryEventKind.MediaArchived,
            normalizedMediaId,
            ct);
        if (archived)
            return null;

        var payloadJson = await historyStore.FindLatestPayloadByMediaId(
            orderId,
            ForemanHistoryEventKind.MediaCompleted,
            normalizedMediaId,
            ct);
        if (payloadJson is null)
            return null;

        var storedPath = TryReadPayloadString(payloadJson, "storedPath");
        if (string.IsNullOrWhiteSpace(storedPath))
            return null;

        var stream = await mediaStorage.OpenReadIfSafe(storedPath, ct);
        if (stream is null)
            return null;

        var contentType = ForemanMediaContentTypePolicy.ResolveSafePreviewContentType(
            TryReadPayloadString(payloadJson, "contentType"));
        return new ForemanMediaPreviewDownload(stream, contentType);
    }

    private static string? TryReadPayloadString(string payloadJson, string propertyName)
    {
        try
        {
            using var document = JsonDocument.Parse(payloadJson);
            if (!document.RootElement.TryGetProperty(propertyName, out var property))
                return null;

            return property.ValueKind == JsonValueKind.String
                ? property.GetString()
                : null;
        }
        catch (JsonException)
        {
            return null;
        }
    }
}

public sealed record ForemanMediaPreviewDownload(
    Stream Content,
    string ContentType);
