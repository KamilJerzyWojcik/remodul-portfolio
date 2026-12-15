using System.Text.Json;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Domain.Workflow;
using static Remodul.Orders.Application.UseCases.ForemanWorkflow.ForemanMediaContentTypePolicy;
using static Remodul.Orders.Application.UseCases.ForemanWorkflow.ForemanMediaUseCaseResults;

namespace Remodul.Orders.Application.UseCases.ForemanWorkflow;

public sealed class ForemanMediaContentUseCase(
    IOrderForemanCommandStore commandStore,
    IOrderForemanHistoryStore historyStore,
    IOrderForemanMediaStorage mediaStorage)
{
    private const int MaxForemanMediaBytes = ForemanMediaLimits.MaxBytes;

    public async Task<OrdersUseCaseResult> UploadMediaContent(
        Guid orderId,
        string mediaId,
        string contentType,
        Stream content,
        long? contentLength,
        OrdersActorContext actor,
        CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(mediaId))
            return ValidationRequired("mediaId");

        if (content is null)
            return ValidationRequired("content");

        if (contentLength is <= 0)
            return Validation("content", "Binary content must not be empty.");

        if (contentLength is > MaxForemanMediaBytes)
            return PayloadTooLarge();

        var order = await commandStore.LoadOrder(orderId, ct);
        if (order is null)
            return NotFound("ORDER_NOT_FOUND");

        var accessViolation = await ForemanMediaAccessPolicy.EnsureMobileForemanAccess(commandStore, order, actor, "foreman-media-upload", ct);
        if (accessViolation is not null)
            return accessViolation;

        var normalizedMediaId = mediaId.Trim();
        var initPayload = await historyStore.FindLatestPayloadByMediaId(orderId, ForemanHistoryEventKind.MediaInitRequested, normalizedMediaId, ct);
        if (initPayload is null)
            return NotFound("FOREMAN_MEDIA_NOT_FOUND");

        var initMime = ForemanMediaPayloadReader.ReadString(initPayload, "mime");
        var normalizedContentType = string.IsNullOrWhiteSpace(contentType)
            ? (initMime ?? "application/octet-stream")
            : contentType.Trim();
        if (IsActiveContentType(normalizedContentType) || IsActiveContentType(initMime))
            return Validation("contentType", "Active content types are not allowed.");

        var extension = ResolveFileExtension(normalizedContentType, initMime);
        var storedPath = mediaStorage.BuildMediaStoredPath(
            orderId,
            ForemanMediaPayloadReader.ReadString(initPayload, "context"),
            ForemanMediaPayloadReader.ReadString(initPayload, "objectId"),
            ForemanMediaPayloadReader.ReadString(initPayload, "shotKey"),
            $"{normalizedMediaId}{extension}");
        if (!mediaStorage.IsPathWithinRoot(storedPath))
            return Conflict("VALIDATION_FILE_PATH_NOT_ALLOWED");

        await using var boundedContent = new BoundedForemanMediaContentStream(content, MaxForemanMediaBytes);
        try
        {
            await mediaStorage.Save(storedPath, boundedContent, ct);
        }
        catch (ForemanMediaPayloadTooLargeException)
        {
            await mediaStorage.TryDelete(storedPath, ct);
            return PayloadTooLarge();
        }

        if (boundedContent.TotalBytesRead <= 0)
        {
            await mediaStorage.TryDelete(storedPath, ct);
            return Validation("content", "Binary content must not be empty.");
        }

        Append(orderId, DateTimeOffset.UtcNow, ForemanHistoryEventKind.MediaContentUploaded, actor, JsonSerializer.Serialize(new
        {
            mediaId = normalizedMediaId,
            contentType = normalizedContentType,
            size = boundedContent.TotalBytesRead,
            storedPath,
        }));

        await commandStore.SaveChanges(ct);
        return SuccessMedia(normalizedMediaId);
    }

    private Guid Append(
        Guid orderId,
        DateTimeOffset occurredAt,
        ForemanHistoryEventKind eventKind,
        OrdersActorContext actor,
        string? payloadJson)
        => historyStore.Append(new ForemanHistoryAppend(
            orderId,
            occurredAt,
            eventKind,
            actor.RoleWire,
            actor.AccountId,
            payloadJson));
}
